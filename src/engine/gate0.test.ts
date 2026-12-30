import { describe, expect, it } from "vitest";
import { GATE0_MODELS } from "../data/gate0";
import { gate0Decision, GATE0_CRITICAL_ROWS, validateBenchRecord, type BenchResult } from "./gate0";

const completeRecord: BenchResult = {
  modelId: "luminous-zelio-wifi-1100",
  serial: "SERIAL-TEST",
  firmwareVersion: "FW-TEST",
  testId: "HIL-TEST",
  date: "2026-12-30",
  operator: "Test operator",
  instruments: [{ name: "Reference meter", calibrationDate: "2026-12-01" }],
  setup: "Proposed controlled bench setup",
  rawLogReference: "bench-log-placeholder",
  measuredValues: [{ name: "Current", value: 10, unit: "A" }],
  rows: GATE0_CRITICAL_ROWS.map((row) => ({
    row,
    result: "PASS",
    evidence: "BENCH_TEST",
    recordId: "record-1",
  })),
  evidence: "BENCH_TEST",
};

describe("Gate 0 evidence gate", () => {
  it("stays NOT PASSED without bench results", () => {
    expect(gate0Decision(GATE0_MODELS, [])).toBe("NOT PASSED");
  });
  it("does not treat public evidence as bench evidence", () => {
    expect(
      gate0Decision(GATE0_MODELS, [
        { ...completeRecord, evidence: "PUBLISHED" } as unknown as BenchResult,
      ]),
    ).toBe("NOT PASSED");
  });
  it("stays NOT PASSED when any critical bench row fails", () => {
    const failed = {
      ...completeRecord,
      rows: completeRecord.rows.map((r, i) => (i === 0 ? { ...r, result: "FAIL" as const } : r)),
    };
    expect(gate0Decision(GATE0_MODELS, [failed])).toBe("NOT PASSED");
  });
  it("validates a complete bench record", () => {
    expect(validateBenchRecord(completeRecord)).toBe(true);
    expect(gate0Decision(GATE0_MODELS, [completeRecord])).toBe("PASSED");
  });
});
