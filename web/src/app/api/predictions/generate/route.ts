import { NextResponse } from "next/server";
import { generatePredictionsForIssue, generatePredictionsForNextIssue } from "@/lib/prediction-service";
import { normalizeIssueNo } from "@/lib/marksix";
import { type StrategyId } from "@/lib/types";

export async function POST(request: Request) {
  try {
    const body = (await request.json().catch(() => ({}))) as {
      issueNo?: string;
      strategies?: StrategyId[];
    };

    if (body.issueNo) {
      const issueNo = normalizeIssueNo(body.issueNo);
      if (!issueNo) {
        return NextResponse.json({ error: "期号必须为 7 位纯数字，例如 2026364" }, { status: 400 });
      }
      const createdRunIds = await generatePredictionsForIssue(issueNo, body.strategies);
      return NextResponse.json({ ok: true, issueNo, createdRunIds });
    }

    const issueNo = await generatePredictionsForNextIssue();
    return NextResponse.json({ ok: true, issueNo });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown error";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
