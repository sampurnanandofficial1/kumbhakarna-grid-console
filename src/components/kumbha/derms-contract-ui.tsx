import { useMemo, useState, useSyncExternalStore } from "react";
import { Link } from "@tanstack/react-router";
import {
  createPartialOffer,
  header,
  InMemoryContract,
  MESSAGE_DESCRIPTIONS,
  STANDARDS_NOTICE,
  type ContractMessages,
} from "../../engine/derms-contract";
import { runContractProof, verifyChain, type AuditTrace } from "../../engine/derms-trace";
import { getAuditTrace, setAuditTrace, subscribeAuditTrace } from "../../engine/derms-session";
import { Panel, ProvenanceBadge } from "./ui";
function downloadTrace(trace: AuditTrace) {
  const url = URL.createObjectURL(
    new Blob([JSON.stringify(trace, null, 2)], { type: "application/json" }),
  );
  const a = document.createElement("a");
  a.href = url;
  a.download = "audit-trace-" + trace.requestId + ".json";
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}
export function ContractConsole() {
  const context = useMemo(() => createPartialOffer(), []),
    handler = useMemo(() => new InMemoryContract(context.request, context.offer), [context]);
  const [status, setStatus] = useState(handler.status),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const trace = useSyncExternalStore(subscribeAuditTrace, getAuditTrace, () => null);
  const { request, offer } = context;
  return (
    <Panel
      title="DERMS partial offer"
      subtitle="SIMULATED · designed in-memory contract, no utility connection"
    >
      <div className="proof-kpis">
        <div>
          <small>Requested</small>
          <b>{request.requestedKVA.toFixed(2)} kVA</b>
        </div>
        <div>
          <small>Offered firm P90</small>
          <b>
            {offer.firmKVA_P90.toFixed(2)} kVA · {offer.decision}
          </b>
        </div>
        <div>
          <small>DERMS to source elsewhere</small>
          <b>{(request.requestedKVA - offer.firmKVA_P90).toFixed(2)} kVA</b>
        </div>
      </div>
      <p className="small-note">
        DERMS is the committed-capacity system of record. Kumbhakarna never offers more than
        device-validated eligibility permits. Behind-the-meter flexible demand (no export).
      </p>
      <ul className="proof-gaps">
        {offer.assumptions.map((a) => (
          <li key={a}>{a}</li>
        ))}
      </ul>
      <p role="status">
        Contract status: {status.state} ·{" "}
        {status.state === "CANCELLED"
          ? "no active commitment"
          : "committed " + status.committedKVA.toFixed(2) + " kVA"}{" "}
        (SIMULATED)
      </p>
      <div className="proof-actions">
        <button
          className="btn btn-primary"
          disabled={status.state !== "OFFERED"}
          onClick={() => {
            setAuditTrace(null);
            setStatus({
              ...handler.confirm({
                ...header(request.requestId),
                confirmedKVA: offer.firmKVA_P90,
                at: 60,
              }),
            });
          }}
        >
          Accept partial
        </button>
        <button
          className="btn btn-secondary"
          disabled={status.state === "CANCELLED"}
          onClick={() => {
            setStatus({
              ...handler.cancel({
                ...header(request.requestId),
                at: 120,
                reason: "User cancelled",
              }),
            });
            setAuditTrace(null);
          }}
        >
          Cancel
        </button>
        <button
          className="btn btn-primary"
          disabled={busy || status.state !== "CONFIRMED"}
          onClick={async () => {
            setBusy(true);
            setError("");
            try {
              const t = await runContractProof(2026, context);
              if (handler.status.state !== "CANCELLED") {
                setAuditTrace(t);
                handler.advance("DISPATCHING", 120);
                handler.advance("ACTIVE", 600);
                setStatus({
                  ...handler.advance("COMPLETED", 1860, t.messages.Status.acknowledgements),
                });
              }
            } catch (e) {
              setError(e instanceof Error ? e.message : "Proof failed");
            } finally {
              setBusy(false);
            }
          }}
        >
          {busy ? "Running emulated event…" : "Run confirmed event"}
        </button>
        <Link className="btn btn-secondary" to="/$page" params={{ page: "proof" }}>
          Open Proof Lab trace
        </Link>
      </div>
      {error && <p role="alert">{error}</p>}
      {trace && status.state === "COMPLETED" && (
        <div className="proof-callout">
          <b>Post-event · SIMULATED</b>
          <p>
            Committed {trace.messages.MeasuredResult.committedKVA.toFixed(2)} kVA vs delivered /
            verified {trace.messages.MeasuredResult.verifiedKVA.toFixed(2)} kVA.
          </p>
          <p>
            Payable draft {trace.messages.MeasuredResult.settlement.payableKVA.toFixed(2)} kVA =
            min(committed, verified) · TEAM MODEL, subject to DISCOM agreement.
          </p>
          <p>
            Kumbhakarna verification uses device meters, smart-meter cross-check and holdout. DISCOM
            meter reconciliation is still required.
          </p>
        </div>
      )}
    </Panel>
  );
}
export function TraceReport({ trace, step }: { trace: AuditTrace; step: number }) {
  const [check, setCheck] = useState("Chain not checked"),
    [tampered, setTampered] = useState<AuditTrace | null>(null);
  const shown = tampered ?? trace,
    current = shown.steps[step],
    result = trace.messages.MeasuredResult;
  return (
    <div className="derms-trace" data-testid="audit-trace">
      <p className="small-note">{shown.notice}</p>
      <div className="proof-actions no-print">
        <button
          className="btn btn-primary"
          onClick={async () => {
            const r = await verifyChain(shown.steps);
            setCheck(r.valid ? "Chain verified · 8/8 steps" : "Chain broken at " + r.brokenAt);
          }}
        >
          Verify chain
        </button>
        <button
          className="btn btn-secondary"
          onClick={() => {
            const changed = structuredClone(trace);
            changed.steps[3]!.data = { tampered: true };
            setTampered(changed);
            setCheck("Tampered copy ready to verify");
          }}
        >
          Tamper copy
        </button>
        <button
          className="btn btn-secondary"
          onClick={() => {
            setTampered(null);
            setCheck("Original trace restored");
          }}
        >
          Restore original trace
        </button>
        <button className="btn btn-secondary" onClick={() => downloadTrace(shown)}>
          Export audit trace
        </button>
        <button className="btn btn-secondary" onClick={() => window.print()}>
          Print settlement-ready report
        </button>
      </div>
      <p role="status" data-testid="chain-result">
        {check}
      </p>
      {current && (
        <div className="trace-step-detail no-print">
          <h4>
            Trace step: {current.id} · {current.at}s <ProvenanceBadge kind={current.provenance} />
          </h4>
          <p className="trace-hash">
            Previous SHA-256: {current.previousHash}
            <br />
            Step SHA-256: {current.hash}
          </p>
          <details>
            <summary>Inspect step JSON</summary>
            <pre>{JSON.stringify(current.data, null, 2)}</pre>
          </details>
        </div>
      )}
      <section className="settlement-report" aria-label="Settlement-ready report">
        <h3>Settlement-ready report · {trace.requestId}</h3>
        <p>EMULATED / SIMULATED · not connected to real devices or utility systems</p>
        <div className="proof-kpis">
          <div>
            <small>Committed · DERMS record</small>
            <b>{result.committedKVA.toFixed(2)} kVA</b>
          </div>
          <div>
            <small>Device-metered · EMULATED</small>
            <b>{result.deviceMeteredKVA.toFixed(2)} kVA</b>
          </div>
          <div>
            <small>Verified · SIMULATED</small>
            <b>{result.verifiedKVA.toFixed(2)} kVA</b>
          </div>
          <div>
            <small>Payable draft · TEAM MODEL</small>
            <b>{result.settlement.payableKVA.toFixed(2)} kVA</b>
          </div>
        </div>
        <p>Payable = min(committed, verified). Subject to DISCOM agreement; no payment is made.</p>
        <p>
          Smart-meter check {result.smartMeterCheckKVA.toFixed(2)} kVA; holdout{" "}
          {result.holdoutEstimateKVA?.toFixed(2) ?? "unavailable"} kVA ±{" "}
          {result.holdoutCI?.toFixed(2) ?? "unavailable"} kVA (95% CI), SIMULATED. Emulated
          transformer-meter delta {result.emulatedTransformerMeterDeltaKVA.toFixed(2)} kVA, not
          independent field evidence.
        </p>
        <p>
          Cross-checks are feeder-model estimates scaled to device energy delivery. Actual DISCOM
          meter reconciliation remains open.
        </p>
        <ul>
          {result.exceptions.map((e) => (
            <li key={e}>{e}</li>
          ))}
        </ul>
        <p className="trace-hash">
          Audit trace: {trace.auditTraceId}
          <br />
          Final SHA-256: {trace.steps[7]?.hash}
        </p>
      </section>
    </div>
  );
}
export function ContractSchemas({ messages }: { messages: ContractMessages }) {
  return (
    <Panel
      title="Designed interface contract"
      subtitle="kumbhakarna-flex-api/0.1 · no HTTP or standards conformance"
    >
      {(Object.keys(messages) as (keyof ContractMessages)[]).map((name) => (
        <details className="disclosure" key={name}>
          <summary>{name} schema and example JSON</summary>
          <p>{MESSAGE_DESCRIPTIONS[name]}</p>
          <p>{STANDARDS_NOTICE}</p>
          <div className="table-scroll">
            <table className="proof-table">
              <thead>
                <tr>
                  <th>Field</th>
                  <th>Runtime type</th>
                  <th>Example / constraints</th>
                </tr>
              </thead>
              <tbody>
                {Object.entries(messages[name]).map(([key, value]) => (
                  <tr key={key}>
                    <td>{key}</td>
                    <td>
                      {value === null
                        ? "number | null"
                        : Array.isArray(value)
                          ? "array"
                          : typeof value}
                    </td>
                    <td className="trace-hash">
                      {typeof value === "object" ? JSON.stringify(value) : String(value)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <pre className="contract-json">{JSON.stringify(messages[name], null, 2)}</pre>
        </details>
      ))}
      <p className="small-note">
        All six examples come from the same typed proof objects and hand-written validators. Times
        are emulated-clock seconds. The Cancel example is not applied to the completed proof.
      </p>
    </Panel>
  );
}
