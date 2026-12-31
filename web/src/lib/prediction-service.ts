import { PredictionStatus } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { normalizeIssueNo } from "@/lib/marksix";
import { allStrategies, generateStrategyResult } from "@/lib/strategies";
import { type StrategyId } from "@/lib/types";

const XINAO_SOURCE_FILTER = { source: { startsWith: "xinao_" } };

function nextIssueNo(issueNo: string): string {
  const numeric = issueNo.match(/^(20\d{2})(\d{3})$/);
  if (numeric) {
    const year = Number(numeric[1]);
    const sequence = Number(numeric[2]);
    return sequence >= 366
      ? `${year + 1}001`
      : `${numeric[1]}${String(sequence + 1).padStart(3, "0")}`;
  }
  const [year, no] = issueNo.split("/");
  const seq = Number(no);
  if (!year || Number.isNaN(seq)) {
    return issueNo;
  }
  return `${year}/${String(seq + 1).padStart(no.length, "0")}`;
}

export async function generatePredictionsForIssue(issueNo: string, strategyIds?: StrategyId[]) {
  const normalizedIssueNo = normalizeIssueNo(issueNo);
  if (!normalizedIssueNo) {
    throw new Error("期号必须为 7 位纯数字，例如 2026364");
  }
  const draws = await prisma.draw.findMany({
    where: XINAO_SOURCE_FILTER,
    orderBy: { drawDate: "desc" },
    take: 200,
  });

  if (draws.length < 20) {
    throw new Error("Not enough history to generate predictions");
  }

  const strategyList = strategyIds ?? allStrategies();
  const createdRuns: number[] = [];

  for (const strategy of strategyList) {
    const result = generateStrategyResult(strategy, draws, normalizedIssueNo);

    const run = await prisma.predictionRun.upsert({
      where: {
        issueNo_strategy_strategyVersion: {
          issueNo: normalizedIssueNo,
          strategy: result.strategy,
          strategyVersion: result.strategyVersion,
        },
      },
      update: {
        createdAt: new Date(),
        status: PredictionStatus.PENDING,
        hitCount: null,
        hitRate: null,
        reviewedAt: null,
        summaryJson: result.zodiacRecommendation ? JSON.stringify(result.zodiacRecommendation) : null,
      },
      create: {
        issueNo: normalizedIssueNo,
        strategy: result.strategy,
        strategyVersion: result.strategyVersion,
        summaryJson: result.zodiacRecommendation ? JSON.stringify(result.zodiacRecommendation) : null,
      },
      select: { id: true },
    });

    await prisma.predictionPick.deleteMany({ where: { runId: run.id } });
    await prisma.predictionPick.createMany({
      data: result.picks.map((pick) => ({
        runId: run.id,
        number: pick.number,
        rank: pick.rank,
        score: pick.score,
        reason: pick.reason,
      })),
    });

    createdRuns.push(run.id);
  }

  return createdRuns;
}

export async function generatePredictionsForNextIssue() {
  const latest = await prisma.draw.findFirst({
    where: XINAO_SOURCE_FILTER,
    orderBy: { drawDate: "desc" },
    select: { issueNo: true },
  });

  if (!latest) {
    throw new Error("No draw history available");
  }

  const targetIssue = nextIssueNo(latest.issueNo);
  await generatePredictionsForIssue(targetIssue);
  return targetIssue;
}

export async function reviewIssue(issueNo: string) {
  const draw = await prisma.draw.findFirst({ where: { issueNo, ...XINAO_SOURCE_FILTER } });
  if (!draw) {
    return { reviewed: 0 };
  }

  const winningSpecial = draw.specialNumber;
  const pendingRuns = await prisma.predictionRun.findMany({
    where: { issueNo, status: PredictionStatus.PENDING },
    include: { picks: true },
  });

  for (const run of pendingRuns) {
    const matched = run.picks
      .map((p) => p.number)
      .filter((n) => n === winningSpecial)
      .sort((a, b) => a - b);

    const hitCount = matched.length;
    const hitRate = run.picks.length === 0 ? 0 : Number((hitCount / run.picks.length).toFixed(4));

    await prisma.predictionRun.update({
      where: { id: run.id },
      data: {
        status: PredictionStatus.REVIEWED,
        hitCount,
        hitRate,
        reviewedAt: new Date(),
      },
    });

    await prisma.predictionReview.upsert({
      where: { runId: run.id },
      update: {
        matchedNumbersJson: JSON.stringify(matched),
        hitCount,
        hitRate,
      },
      create: {
        runId: run.id,
        drawId: draw.id,
        matchedNumbersJson: JSON.stringify(matched),
        hitCount,
        hitRate,
      },
    });
  }

  return { reviewed: pendingRuns.length };
}
