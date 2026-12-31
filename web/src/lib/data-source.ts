import { parseDrawCsv, readLocalCsv } from "@/lib/csv";
import { type CsvDrawRecord } from "@/lib/types";
import { loadXinaoApiRecords, loadXinaoHistoricalCsvRecords } from "@/lib/xinao-source";

function loadLocalCsvRecords(): CsvDrawRecord[] {
  const path = process.env.XINAO_HISTORY_CSV_PATH?.trim() || "./xinao-history.csv";
  const records = parseDrawCsv(readLocalCsv(path)).map((record) => ({ ...record, source: "xinao_history_csv" }));
  if (records.length === 0) {
    throw new Error(`本地新澳CSV没有有效记录：${path}`);
  }
  return records;
}

export async function loadXinaoBootstrapRecords(): Promise<CsvDrawRecord[]> {
  try {
    return await loadXinaoHistoricalCsvRecords();
  } catch (error) {
    const csvError = error instanceof Error ? error.message : String(error);
    try {
      return await loadXinaoApiRecords();
    } catch (apiError) {
      throw new Error(
        `GitHub/本地全量CSV与公开API均不可用。CSV: ${csvError}；API: ${apiError instanceof Error ? apiError.message : String(apiError)}`,
      );
    }
  }
}

export async function loadDrawRecords(): Promise<CsvDrawRecord[]> {
  const provider = (process.env.RESULT_PROVIDER || "xinao").trim().toLowerCase();
  if (provider === "csv") {
    return loadLocalCsvRecords();
  }
  if (provider !== "xinao" && provider !== "auto") {
    throw new Error(`不支持的数据源 RESULT_PROVIDER=${provider}；请使用 xinao 或 csv`);
  }

  try {
    return await loadXinaoHistoricalCsvRecords();
  } catch (csvError) {
    try {
      return await loadXinaoApiRecords();
    } catch (apiError) {
      throw new Error(
        `GitHub/本地全量CSV与公开API均不可用。CSV: ${csvError instanceof Error ? csvError.message : String(csvError)}；API: ${apiError instanceof Error ? apiError.message : String(apiError)}`,
      );
    }
  }
}
