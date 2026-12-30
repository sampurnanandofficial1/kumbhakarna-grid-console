import evidence from "../../data/m1-evidence.json";
import { reference } from "../../data/reference";
import { KpiCard, Panel, ProvenanceBadge } from "./ui";

const number = (value: number) => value.toFixed(2);
export function EngineHeadlines() {
  const firm = evidence.flex.find((row) => row.enrolment === 0.4);
  const scenario = evidence.scenarios.find((row) => row.runs === 4);
  return (
    <section className="section-block">
      <h2>Engine evidence · not field performance</h2>
      <p className="small-note">
        SIMULATED · seed 2026 · unchanged parameters · base cell 60 runs, flex 200 events, scenario
        grid 4 runs/cell (default); 20 runs/cell is a sensitivity check.
      </p>
      <div className="kpi-grid">
        <KpiCard
          label="Base-case overload-energy reduction"
          value={evidence.baseReduction.toFixed(2) + "%"}
          provenance="SIMULATED"
          detail="No control → transformer-aware Smart Recharge"
        />
        <KpiCard
          label="Firm P90 at 40% enrolment"
          value={firm?.firmP90.toFixed(2) ?? "—"}
          unit="kVA"
          provenance="SIMULATED"
          detail="Behind-the-meter flexible demand (no export)"
        />
        <KpiCard
          label="Validation metrics within indicative tolerance"
          value={
            evidence.validation.filter((row) => row.status === "Within").length +
            "/" +
            evidence.validation.length
          }
          provenance="SIMULATED"
          detail="Two Review rows; not validation against field data"
        />
        <KpiCard
          label="81-scenario median overload-energy reduction"
          value={scenario?.median.toFixed(2) + "%"}
          provenance="SIMULATED"
          detail="4 runs/cell · P10–P90 19.57–94.65%; 20-run sensitivity median 44.13%"
        />
      </div>
    </section>
  );
}
function CrossCheckTable({
  rows,
}: {
  rows: {
    metric: string;
    engine: string;
    team: string;
    delta: string;
    cause: string;
    status: string;
  }[];
}) {
  return (
    <div className="table-wrap">
      <table>
        <thead>
          <tr>
            {[
              "Metric",
              "Engine · SIMULATED",
              "Team model · TEAM MODEL",
              "Delta",
              "Cause",
              "Status",
            ].map((h) => (
              <th key={h}>{h}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, index) => (
            <tr key={index}>
              <td>{row.metric}</td>
              <td>{row.engine}</td>
              <td>{row.team}</td>
              <td>{row.delta}</td>
              <td>{row.cause}</td>
              <td>{row.status}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
export function MethodReconciliation() {
  const rows = evidence.scenarios.map((row) => ({
    metric: `81-scenario median overload-energy reduction · ${row.runs} runs/cell`,
    engine: number(row.median) + "%",
    team: "48%",
    delta: number(row.median - 48) + " pp",
    cause:
      "Same strategy pair and metric. Original team seeds/run notebook unavailable; 48% is not reproduced.",
    status: "Unreconciled reference",
  }));
  const no = evidence.validation.find(
    (row) => row.strategy === "No control" && row.key === "overloadKVAh",
  );
  const smart = evidence.validation.find(
    (row) => row.strategy === "Smart Recharge · transformer-aware" && row.key === "overloadKVAh",
  );
  if (no && smart) {
    const teamReduction = ((no.teamModel - smart.teamModel) / no.teamModel) * 100;
    rows.push({
      metric: "Base-case overload-energy reduction · 60 runs",
      engine: number(evidence.baseReduction) + "%",
      team: number(teamReduction) + "%",
      delta: number(evidence.baseReduction - teamReduction) + " pp",
      cause: "Separate model implementations; no calibration applied.",
      status: "Cross-check only",
    });
  }
  for (const row of evidence.validation.filter((row) => row.status === "Review"))
    rows.push({
      metric: row.strategy + " · " + row.metric,
      engine: number(row.engine),
      team: number(row.teamModel),
      delta: number(row.delta),
      cause:
        "Correct per-run metric implementation; neither alternative mean-profile aggregation reproduces the team target. Original team implementation is unavailable.",
      status: "Review · implementation delta, not proven bug",
    });
  for (const row of evidence.flex) {
    const target = reference.calibrationTargets.firmCapacity.find(
      (t) => t.enrolment === row.enrolment,
    );
    rows.push({
      metric: `Firm P90 · ${row.enrolment * 100}% enrolment (kVA)`,
      engine: number(row.firmP90),
      team: number(target?.p90KVA ?? 0),
      delta: number(row.firmP90 - (target?.p90KVA ?? 0)),
      cause: "Deterministic synthetic population and event exclusions; no field delivery.",
      status: "Cross-check only",
    });
  }
  return (
    <Panel
      title="Method Reconciliation"
      subtitle="Engine is headline evidence; team numbers are separate cross-checks, never field results."
    >
      <ProvenanceBadge kind="SIMULATED" /> <ProvenanceBadge kind="TEAM MODEL" />
      <p className="small-note">
        Scenario metric: median of 81 cell-level percentage reductions in mean run overload energy,
        NO_CONTROL → SMART_DT_AWARE. Grid: pre-load 70/80/90%, inverter 30/50/70%, outage 1/2/4 h,
        AC 10/20/30%. Seed 2026 + cell index × 104729; run offset × 7919. Runs/cell 4 and 20 are
        computed independently.
      </p>
      <CrossCheckTable rows={rows} />
      <details className="disclosure">
        <summary>All base-cell validation cross-checks</summary>
        <CrossCheckTable
          rows={evidence.validation.map((row) => ({
            metric: row.strategy + " · " + row.metric,
            engine: number(row.engine),
            team: number(row.teamModel),
            delta: number(row.delta),
            cause:
              "Mean of per-run metrics; unchanged model. Indicative tolerance ±" +
              number(row.tolerance),
            status: row.status,
          }))}
        />
      </details>
      {evidence.scenarios.map((scenario) => (
        <details className="disclosure" key={scenario.runs}>
          <summary>Sensitivity grid · all 54 cross-checks · {scenario.runs} runs/cell</summary>
          <p className="small-note">
            Each of the nine pre-load/inverter groups is the equal-weight mean of its nine outage/AC
            combinations. Team grid columns are peak %, minutes above 120%, overload kVAh, each
            no-control then transformer-aware. Team averaging and seed details are unavailable.
          </p>
          <CrossCheckTable
            rows={scenario.sensitivity.map((row) => ({
              metric: `${row.preLoadPct}% / ${Number(row.inverterShare) * 100}% · ${row.strategy} · ${row.metric}`,
              engine: number(row.engine),
              team: number(row.teamModel),
              delta: number(row.delta),
              cause:
                "Engine mean of nine outage/AC combinations vs separate team grid; methodology cannot be fully matched.",
              status: "Cross-check only",
            }))}
          />
        </details>
      ))}
      <p className="small-note">
        No model parameter was tuned. The 48% reference and two Review rows remain unresolved
        pending the original team model notebook; the current engine values are the reproducible
        evidence.
      </p>
    </Panel>
  );
}
