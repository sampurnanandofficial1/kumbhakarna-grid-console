import type { Gate0ModelId } from "../data/gate0";
export const GATE0_CRITICAL_ROWS = [
  "charge-current-limit",
  "forced-battery-mode",
  "telemetry",
  "local-expiry-offline-fallback",
  "authenticated-command-channel",
  "warranty-signoff",
] as const;
export type Gate0CriticalRow = (typeof GATE0_CRITICAL_ROWS)[number];
export type BenchResult = {
  modelId: Gate0ModelId;
  serial: string;
  firmwareVersion: string;
  testId: string;
  date: string;
  operator: string;
  instruments: { name: string; serial?: string; calibrationDate: string }[];
  setup: string;
  rawLogReference: string;
  measuredValues: { name: string; value: number; unit: string }[];
  rows: {
    row: Gate0CriticalRow;
    result: "PASS" | "FAIL";
    evidence: "BENCH_TEST";
    recordId: string;
  }[];
  evidence: "BENCH_TEST";
};
export function validateBenchRecord(value: unknown): value is BenchResult {
  if (!value || typeof value !== "object") return false;
  const r = value as Partial<BenchResult>;
  if (
    typeof r.modelId !== "string" ||
    !r.serial?.trim() ||
    !r.firmwareVersion?.trim() ||
    !r.testId?.trim() ||
    !r.date?.trim() ||
    !r.operator?.trim() ||
    !r.setup?.trim() ||
    !r.rawLogReference?.trim() ||
    r.evidence !== "BENCH_TEST" ||
    !Array.isArray(r.instruments) ||
    !Array.isArray(r.measuredValues) ||
    !Array.isArray(r.rows)
  )
    return false;
  if (!r.instruments.every((i) => i.name?.trim() && i.calibrationDate?.trim())) return false;
  if (!r.measuredValues.every((m) => m.name?.trim() && Number.isFinite(m.value) && m.unit?.trim()))
    return false;
  return r.rows.every(
    (row) =>
      GATE0_CRITICAL_ROWS.includes(row.row) &&
      ["PASS", "FAIL"].includes(row.result) &&
      row.evidence === "BENCH_TEST" &&
      !!row.recordId?.trim(),
  );
}
export function gate0Decision(
  models: readonly { id: Gate0ModelId }[],
  results: readonly BenchResult[],
): "PASSED" | "NOT PASSED" {
  for (const model of models) {
    const records = results.filter((r) => r.modelId === model.id && validateBenchRecord(r));
    const passed = new Set(
      records.flatMap((r) => r.rows.filter((x) => x.result === "PASS").map((x) => x.row)),
    );
    if (GATE0_CRITICAL_ROWS.every((row) => passed.has(row))) return "PASSED";
  }
  return "NOT PASSED";
}
