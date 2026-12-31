import { prisma } from "@/lib/prisma";
import { type CsvDrawRecord } from "@/lib/types";

function sortAndDedupe(records: CsvDrawRecord[]): CsvDrawRecord[] {
  const merged = new Map<string, CsvDrawRecord>();

  for (const record of records) {
    merged.set(record.issueNo, record);
  }

  return [...merged.values()].sort((a, b) => a.drawDate.getTime() - b.drawDate.getTime());
}

function resolveSource(record: CsvDrawRecord): string {
  return record.source ?? "unknown";
}

export async function upsertDrawRecords(records: CsvDrawRecord[]) {
  const merged = sortAndDedupe(records);
  const existingByIssue = new Map<string, {
    drawDate: Date;
    numbersJson: string;
    specialNumber: number;
    source: string | null;
  }>();
  const issueChunks: string[][] = [];
  for (let index = 0; index < merged.length; index += 500) {
    issueChunks.push(merged.slice(index, index + 500).map((record) => record.issueNo));
  }

  for (const issues of issueChunks) {
    const existing = await prisma.draw.findMany({
      where: { issueNo: { in: issues } },
      select: {
        issueNo: true,
        drawDate: true,
        numbersJson: true,
        specialNumber: true,
        source: true,
      },
    });
    for (const draw of existing) {
      existingByIssue.set(draw.issueNo, draw);
    }
  }

  const newRecords = merged.filter((record) => !existingByIssue.has(record.issueNo));
  const inserted = newRecords.length === 0
    ? 0
    : (await prisma.draw.createMany({
      data: newRecords.map((record) => ({
        issueNo: record.issueNo,
        drawDate: record.drawDate,
        numbersJson: JSON.stringify(record.numbers),
        specialNumber: record.specialNumber,
        source: resolveSource(record),
      })),
      skipDuplicates: true,
    })).count;
  let updated = 0;
  let latestIssue = "";

  for (const record of merged) {
    const numbersJson = JSON.stringify(record.numbers);
    const source = resolveSource(record);
    const existing = existingByIssue.get(record.issueNo);

    if (!existing) {
      latestIssue = record.issueNo;
      continue;
    }

    const changed =
      existing.drawDate.getTime() !== record.drawDate.getTime() ||
      existing.numbersJson !== numbersJson ||
      existing.specialNumber !== record.specialNumber ||
      existing.source !== source;

    if (changed) {
      await prisma.draw.update({
        where: { issueNo: record.issueNo },
        data: {
          drawDate: record.drawDate,
          numbersJson,
          specialNumber: record.specialNumber,
          source,
        },
      });
      updated += 1;
    }

    latestIssue = record.issueNo;
  }

  return {
    totalRecords: merged.length,
    inserted,
    updated,
    latestIssue,
  };
}
