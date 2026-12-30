import { reference } from "../data/reference";
import { mean, percentile } from "./rng";
import type { ScenarioCell } from "./scenarios";
import type { RestorationResult, StrategyResult } from "./restoration";

export const validationMetrics = [
  ["Peak loading (%)", "peakPct", 3],
  ["Minutes above 100%", "minAbove100", 10],
  ["Minutes above 120%", "minAbove120", 3],
  ["Overload energy (kVAh)", "overloadKVAh", 0],
  ["Ageing equivalent minutes", "ageingEqMin", 0],
  ["Maximum hot-spot (°C)", "maxHotSpotC", 3],
] as const;
export function reductionPct(noControl: number, smart: number) {
  return noControl > 0 ? ((noControl - smart) / noControl) * 100 : 0;
}
export function validationRows(result: RestorationResult) {
  const keys = ["NO_CONTROL", "RANDOM_DELAY", "SMART_LOCAL", "SMART_DT_AWARE", "COUNTERFACTUAL"];
  return result.results.flatMap((row) => {
    const target = reference.calibrationTargets.baseCell[keys.indexOf(row.key)];
    if (!target) throw new Error("Missing team reference for " + row.key);
    return validationMetrics.map(([metric, key, fixedTolerance]) => {
      const engine = row[key];
      const teamModel = target[key];
      const tolerance = fixedTolerance || Math.max(1, Math.abs(teamModel) * 0.2);
      return {
        strategy: row.label,
        key,
        metric,
        engine,
        teamModel,
        delta: engine - teamModel,
        tolerance,
        status: Math.abs(engine - teamModel) <= tolerance ? "Within" : "Review",
      };
    });
  });
}
export function scenarioSummary(cells: ScenarioCell[]) {
  const reductions = cells.map((cell) => {
    const no = cell.result.results.find((r) => r.key === "NO_CONTROL");
    const smart = cell.result.results.find((r) => r.key === "SMART_DT_AWARE");
    if (!no || !smart) throw new Error("Missing scenario strategy pair");
    return reductionPct(no.overloadKVAh, smart.overloadKVAh);
  });
  return {
    median: percentile(reductions, 0.5),
    p10: percentile(reductions, 0.1),
    p90: percentile(reductions, 0.9),
  };
}
export function sensitivityRows(cells: ScenarioCell[]) {
  return reference.calibrationTargets.sensitivityGrid.flatMap((target) => {
    const [pre, inv] = target;
    const group = cells.filter((c) => c.preLoadPct === pre && c.inverterShare === inv);
    if (group.length !== 9)
      throw new Error("Sensitivity group must have nine outage/AC combinations");
    return (["NO_CONTROL", "SMART_DT_AWARE"] as const).flatMap((strategy, offset) =>
      (["peakPct", "minAbove120", "overloadKVAh"] as const).map((key, index) => {
        const values = group.map((c) => {
          const row: StrategyResult | undefined = c.result.results.find((r) => r.key === strategy);
          if (!row) throw new Error("Missing sensitivity strategy");
          return row[key];
        });
        const engine = mean(values),
          teamModel = target[2 + index * 2 + offset];
        if (teamModel === undefined) throw new Error("Missing sensitivity reference value");
        return {
          preLoadPct: pre,
          inverterShare: inv,
          strategy,
          metric: key,
          engine,
          teamModel,
          delta: engine - teamModel,
        };
      }),
    );
  });
}
