import { parse } from "csv-parse/sync";
import fs from "node:fs";
import path from "node:path";
import { type CsvDrawRecord } from "@/lib/types";
import { normalizeIssueNo } from "@/lib/marksix";

const ISSUE_KEYS = ["期号", "期號", "期數", "issueNo", "issue_no", "drawNo", "expect", "qihao"];
const DATE_KEYS = ["日期", "开奖日期", "date", "drawDate", "draw_date", "openTime"];
const COMBINED_NUMBERS_KEYS = ["中奖号码", "中獎號碼", "正码", "正碼", "numbers", "result", "openCode"];
const SPECIAL_KEYS = ["特别号码", "特別號碼", "特码", "特碼", "specialNumber", "special", "n7", "no7"];

function normalizeHeaderKey(key: string): string {
  return key.replace(/\uFEFF/g, "").trim();
}

function pickValue(row: Record<string, string>, keys: string[]): string | undefined {
  for (const k of keys) {
    if (row[k] !== undefined && row[k] !== null && `${row[k]}`.trim() !== "") {
      return `${row[k]}`.trim();
    }
  }
  return undefined;
}

function parseNumbers(value: string): number[] {
  return value
    .split(/[^\d]+/)
    .filter(Boolean)
    .map((n) => Number(n))
    .filter((n) => Number.isInteger(n) && n >= 1 && n <= 49);
}

function parseSplitNumberColumns(row: Record<string, string>): number[] {
  const keysByNumber = Array.from({ length: 6 }, (_, index) => {
    const number = index + 1;
    return [
      String(number),
      `中奖号码 ${number}`,
      `中獎號碼 ${number}`,
      `平码${number}`,
      `正码 ${number}`,
      `正碼 ${number}`,
      `正码${number}`,
      `正碼${number}`,
      `n${number}`,
      `no${number}`,
    ];
  });
  const values = keysByNumber.map((keys) => pickValue(row, keys));
  if (values.some((value) => value === undefined)) {
    return [];
  }
  const numbers = values.map((value) => Number(value));
  return numbers.every((number) => Number.isInteger(number) && number >= 1 && number <= 49)
    ? numbers
    : [];
}

export function parseDrawCsv(csvRaw: string): CsvDrawRecord[] {
  const records = parse(csvRaw, {
    columns: true,
    skip_empty_lines: true,
    trim: true,
  }) as Record<string, string>[];

  return records
    .map((rawRow) => {
      const row: Record<string, string> = {};
      for (const [k, v] of Object.entries(rawRow)) {
        row[normalizeHeaderKey(k)] = v;
      }

      const issueNo = normalizeIssueNo(pickValue(row, ISSUE_KEYS));
      const drawDateText = pickValue(row, DATE_KEYS);
      const drawDate = drawDateText
        ? new Date(/^\d{4}-\d{2}-\d{2}$/.test(drawDateText) ? `${drawDateText}T12:00:00Z` : drawDateText)
        : null;

      let numbers: number[] = [];
      const combined = pickValue(row, COMBINED_NUMBERS_KEYS);
      if (combined) {
        numbers = parseNumbers(combined);
      } else {
        numbers = parseSplitNumberColumns(row);
      }

      const specialText = pickValue(row, SPECIAL_KEYS);
      const specialNumber = Number(specialText ?? numbers[6]);
      if (numbers.length >= 7) {
        numbers = numbers.slice(0, 6);
      }

      if (!issueNo || !drawDate || Number.isNaN(drawDate.getTime())) {
        return null;
      }
      if (numbers.length !== 6) {
        return null;
      }
      if (!Number.isInteger(specialNumber) || specialNumber < 1 || specialNumber > 49) {
        return null;
      }

      return {
        issueNo,
        drawDate,
        numbers,
        specialNumber,
      } satisfies CsvDrawRecord;
    })
    .filter((v): v is CsvDrawRecord => Boolean(v))
    .sort((a, b) => a.drawDate.getTime() - b.drawDate.getTime());
}

export function readLocalCsv(filePath: string): string {
  const full = path.resolve(process.cwd(), filePath);
  return fs.readFileSync(full, "utf8");
}
