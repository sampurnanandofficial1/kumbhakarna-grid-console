import { writeFileSync } from "node:fs";
import { DEVICE_FAULT_CASES, DEVICE_SEED, runDeviceFaultSuite } from "../src/engine/device";

const results = runDeviceFaultSuite();
const lines = [
  "# Proof Lab — deterministic fault-injection log",
  "",
  `- Seed: ${DEVICE_SEED}`,
  "- Provenance: EMULATED · software-only; not hardware-validated",
  "- Clock: simulated seconds; no wall-clock timing used by the engine",
  `- Result: ${results.filter((x) => x.passed).length}/${results.length} passing`,
  "",
  "| Case | Fault | Expected | Observed | Result |",
  "|---|---|---|---|---|",
  ...results.map(
    (x) =>
      `| ${x.id} | ${DEVICE_FAULT_CASES.find((item) => item.id === x.id)?.fault ?? x.id} | ${x.expected.replaceAll("|", "\\|")} | ${x.observed.replaceAll("|", "\\|")} | ${x.passed ? "PASS" : "FAIL"} |`,
  ),
  "",
  "This log is generated from the same case definitions used by Vitest and the Proof Lab UI.",
  "No inverter, OEM cloud or DISCOM system is connected. No latency SLA or field result is claimed.",
  "",
];
const markdown = lines.join("\n");
writeFileSync("docs/PROOF_TEST_LOG.md", markdown);
if (results.some((x) => !x.passed)) {
  console.error("Proof fault suite failed; see docs/PROOF_TEST_LOG.md");
  process.exitCode = 1;
} else {
  console.log(`Generated docs/PROOF_TEST_LOG.md: ${results.length}/${results.length} passing`);
}
