import { writeFileSync } from "node:fs";
import { DEFAULT_RESTORATION, simulateRestoration } from "../src/engine/restoration";
import { DEFAULT_FLEX, runFlexEvents } from "../src/engine/flex";
import { run81Scenarios } from "../src/engine/scenarios";
import {
  reductionPct,
  scenarioSummary,
  sensitivityRows,
  validationRows,
} from "../src/engine/reconciliation";
const base = await simulateRestoration({ ...DEFAULT_RESTORATION, seed: 2026, runs: 60 });
const no = base.results.find((r) => r.key === "NO_CONTROL")!;
const smart = base.results.find((r) => r.key === "SMART_DT_AWARE")!;
const scenarios = [];
for (const runs of [4, 20]) {
  const cells = await run81Scenarios({ ambientC: 32, thermalDesign: "generic", seed: 2026 }, runs);
  const sensitivity = sensitivityRows(cells);
  scenarios.push({ runs, seed: 2026, ...scenarioSummary(cells), sensitivity });
  console.log(`Completed ${runs} runs/cell: ${JSON.stringify(scenarioSummary(cells))}`);
}
const flex = [0.25, 0.4, 0.6].map((enrolment) => {
  const result = runFlexEvents({ ...DEFAULT_FLEX, enrolment, events: 200, seed: 2026 });
  return {
    enrolment,
    enrolledHomes: result.funnel[1]?.count ?? 0,
    firmP90: result.p90FirmKVA,
    averageKVA: result.averageKVA,
  };
});
const output = {
  provenance: "SIMULATED",
  seed: 2026,
  baseRuns: 60,
  baseReduction: reductionPct(no.overloadKVAh, smart.overloadKVAh),
  diagnostics: base.results.map((row) => ({
    strategy: row.key,
    minutesAbove120OfMeanProfile: row.loading.filter((value) => value > 120).length,
    overloadOfMeanProfile: row.loading.reduce(
      (sum, value) => sum + (Math.max(0, value - 100) * 250) / 100 / 60,
      0,
    ),
  })),
  validation: validationRows(base),
  scenarios,
  flex,
};
writeFileSync(
  process.argv[2] ?? "/tmp/m1-reconciliation.json",
  JSON.stringify(output, null, 2) + "\n",
);
console.log(
  JSON.stringify({
    baseReduction: output.baseReduction,
    within: output.validation.filter((r) => r.status === "Within").length,
    flex,
  }),
);
