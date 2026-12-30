import { expect, it } from "vitest";
import { FLEX_POWER_FACTOR, reserveGuard } from "./flex";
import { reductionPct, validationRows } from "./reconciliation";
import { DEFAULT_RESTORATION, simulateRestoration } from "./restoration";
it("computes overload-energy reduction against no control, not the counterfactual", () => {
  expect(reductionPct(45.72, 23.27)).toBeCloseTo(49.1032, 3);
});
it("retains the existing no-export power-factor conversion", () => {
  expect(FLEX_POWER_FACTOR).toBe(0.87);
  expect(reserveGuard(0.99, 0.3, 1, 1, 30, 0.6, 2).reliefKVA).toBeCloseTo(0.3 / 0.87, 12);
});
it("retains both disclosed review rows without calibration", async () => {
  const rows = validationRows(await simulateRestoration({ ...DEFAULT_RESTORATION, runs: 60 }));
  expect(rows.filter((r) => r.status === "Within")).toHaveLength(28);
  expect(rows.filter((r) => r.status === "Review").map((r) => [r.strategy, r.key])).toEqual([
    ["Smart Recharge · local", "minAbove120"],
    ["Counterfactual", "overloadKVAh"],
  ]);
  expect(
    rows.find((r) => r.strategy === "Smart Recharge · local" && r.key === "minAbove120")?.engine,
  ).toBeCloseTo(9.12, 2);
  expect(
    rows.find((r) => r.strategy === "Counterfactual" && r.key === "overloadKVAh")?.engine,
  ).toBeCloseTo(10.62, 2);
}, 30000);
