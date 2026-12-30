import { useEffect, useMemo, useRef, useState } from "react";
import {
  createDevice,
  acceptCommand,
  makeCommand,
  tickDevice,
  DEVICE_FAULT_CASES,
  runDeviceFaultSuite,
  DEVICE_POLICY_VERSION,
  DEVICE_SEED,
  DEVICE_TRANSITIONS,
  buildEmulatedFleet,
  advanceRestoration,
  applyOutage,
  applyRestoration,
  localReset,
} from "../../engine/device";
import { buildDemoFeeder } from "../../engine/feeder";
import { reserveGuard } from "../../engine/flex";
import {
  createSessionKeyPair,
  signDeviceCommand,
  EmulatedDeviceKeyring,
  EmulatedTransport,
} from "../../engine/device-crypto";
import { GATE0_MODEL, GATE0_MODELS, GATE0_ROWS, GATE0_CRITICAL_ROW_MAP } from "../../data/gate0";
import { benchResults } from "../../data/bench-results";
import { gate0Decision } from "../../engine/gate0";
import { sourceById } from "../../data/sources";
import { PageHeader, Panel, ProvenanceBadge } from "./ui";
import { Download, RotateCcw, ArrowLeft, ArrowRight, Zap, WifiOff } from "lucide-react";
import {
  LineChart,
  Line,
  ResponsiveContainer,
  CartesianGrid,
  XAxis,
  YAxis,
  Tooltip,
} from "recharts";

const demoSteps = [
  [
    "DERMS request",
    "A utility DERMS requests a location-specific 15–30 minute flexibility event. The cloud request remains advisory until each device validates it.",
  ],
  [
    "Eligibility",
    "Kumbhakarna maps enrolled homes and estimates conservative availability. Each device checks its own SOC, reserve, opt-out and capability limits.",
  ],
  [
    "Signed command",
    "An ephemeral ECDSA P-256 key signs canonical command JSON. The device verifies signature, identity, nonce, policy version and expiry.",
  ],
  [
    "Local execution",
    "The device emulator enters Battery-Switch while mains is healthy. Reserve Guard is checked at acceptance and every simulated tick.",
  ],
  [
    "Exceptions",
    "One household opts out and one device loses connectivity. Local safety continues; telemetry is buffered.",
  ],
  [
    "Telemetry",
    "Device telemetry and an emulated transformer-meter sample are collected on the simulated clock.",
  ],
  [
    "Verification",
    "Device meter, smart-meter cross-check and holdout estimate are reconciled. This is software evidence, not field M&V.",
  ],
  [
    "Settlement-ready report",
    "The report separates available, committed and delivered capacity. Settlement rules remain subject to DISCOM agreement.",
  ],
] as const;
const responsibilities = [
  ["Identify constrained transformer / feeder", "A", "C", "—", "—"],
  ["Issue location, kVA, window and priority request", "A/R", "C", "—", "—"],
  ["Offer capacity and forecast P90", "C", "A/R", "C", "—"],
  ["Approve or cancel event", "A/R", "C", "—", "—"],
  ["Household mapping and eligibility", "C", "A/R", "C", "C"],
  ["Dispatch coordination and stagger", "C", "A/R", "R", "—"],
  ["Reserve Guard, expiry, override, anti-replay", "—", "C", "A/R", "C"],
  ["Telemetry collection", "C", "R", "R", "—"],
  ["Verification and metering reconciliation", "A", "R", "C", "—"],
  ["Settlement rules and approval", "A/R", "C", "—", "—"],
  ["Audit trail", "C", "A/R", "R", "—"],
  ["Household consent and credits", "C", "R", "—", "A/R"],
] as const;
function save(name: string, body: string, type: string) {
  const u = URL.createObjectURL(new Blob([body], { type }));
  const a = document.createElement("a");
  a.href = u;
  a.download = name;
  a.click();
  URL.revokeObjectURL(u);
}
function initialDevice() {
  const dt = buildDemoFeeder(DEVICE_SEED).find((x) => x.id === "DT-0412")!;
  return (
    buildEmulatedFleet(dt, DEVICE_SEED)[0] ?? createDevice("DEV-DEMO", "H-1", DEVICE_SEED, 0.96)
  );
}
export function ProofLab() {
  const keyringRef = useRef<EmulatedDeviceKeyring | null>(null);
  const [step, setStep] = useState(0),
    [device, setDevice] = useState(initialDevice),
    [pair, setPair] = useState<CryptoKeyPair | null>(null),
    [signature, setSignature] = useState("Generating ephemeral session key…"),
    [result, setResult] = useState("No event dispatched"),
    [clock, setClock] = useState(0),
    [ran, setRan] = useState(false),
    [fresh, setFresh] = useState(true),
    [exceptions, setExceptions] = useState("No injected exceptions in latest run");
  const faults = useMemo(() => runDeviceFaultSuite(), []);
  const gateStatus = gate0Decision(GATE0_MODELS, benchResults);

  const dt = useMemo(() => buildDemoFeeder(DEVICE_SEED).find((x) => x.id === "DT-0412")!, []);
  const baseline = useMemo(() => initialDevice(), []);
  const projected = reserveGuard(
    baseline.soc,
    baseline.backedLoadW / 1000,
    1,
    1,
    20,
    baseline.reserveFloor,
    1,
  );
  const restoration = useMemo(() => {
    const d = initialDevice();
    applyOutage(d);
    applyRestoration(d);
    return Array.from({ length: 13 }, (_, i) => {
      const minute = i * 5;
      const x = advanceRestoration(
        d,
        minute,
        98 + (i % 4) * 5,
        { capW: 520, observedAt: fresh ? Math.max(0, minute * 60 - 60) : 0 },
        minute * 60,
      );
      return { minute, current: x.chargeCurrentA, soc: d.soc * 100, grid: x.gridImportW };
    });
  }, [fresh]);
  const eventTrajectory = useMemo(() => {
    const d = initialDevice();
    const c = makeCommand({
      deviceId: d.id,
      eventId: "SOC-TRACE",
      nonce: "SOC-N",
      action: "BATTERY_SWITCH",
      startAt: 0,
      endAt: 1200,
      expiresAt: 300,
      issuedAt: 0,
      policyVersion: DEVICE_POLICY_VERSION,
      keyId: "demo",
    });
    acceptCommand(d, c, 0, true);
    return Array.from({ length: 21 }, (_, i) => {
      if (i > 0) tickDevice(d, i * 60);
      return {
        minute: i,
        soc: Number((d.soc * 100).toFixed(2)),
        projected: Number((projected.projectedSOC * 100).toFixed(2)),
        reserve: Number((d.reserveFloor * 100).toFixed(2)),
      };
    });
  }, [projected.projectedSOC]);
  useEffect(() => {
    let live = true;
    void createSessionKeyPair()
      .then((k) => {
        if (live) {
          const keyring = new EmulatedDeviceKeyring();
          keyring.register(initialDevice().id, "ephemeral", k.publicKey);
          keyringRef.current = keyring;
          setPair(k);
          setSignature("Ephemeral keypair ready · device public key held in memory only");
        }
      })
      .catch(() => setSignature("WebCrypto unavailable"));
    return () => {
      live = false;
      keyringRef.current = null;
    };
  }, []);
  const run = async () => {
    if (!pair) return;
    const d = initialDevice();
    const c = makeCommand({
      deviceId: d.id,
      eventId: "PROOF-2026",
      nonce: "N-2026-1",
      action: "BATTERY_SWITCH",
      startAt: 0,
      endAt: 1200,
      expiresAt: 300,
      issuedAt: 0,
      policyVersion: DEVICE_POLICY_VERSION,
      keyId: "ephemeral",
    });
    keyringRef.current?.register(d.id, "ephemeral", pair.publicKey);
    const signed = await signDeviceCommand(c, pair.privateKey);
    const verified = await (keyringRef.current?.verify(signed) ?? Promise.resolve(false));
    const ack = acceptCommand(d, signed, 0, verified);
    setSignature(verified ? "ECDSA P-256 / SHA-256 verified" : "Signature invalid");
    let last = ack;
    for (let t = 60; t <= 1260; t += 60) last = tickDevice(d, t) ?? last;
    const fleet = buildEmulatedFleet(dt, DEVICE_SEED);
    if (fleet[0]) {
      keyringRef.current?.register(fleet[0].id, "ephemeral", pair.publicKey);
      const c = makeCommand({
        deviceId: fleet[0].id,
        eventId: "EXCEPTION-OPTOUT",
        nonce: "N-OPTOUT",
        action: "BATTERY_SWITCH",
        startAt: 0,
        endAt: 1200,
        expiresAt: 300,
        issuedAt: 0,
        policyVersion: DEVICE_POLICY_VERSION,
        keyId: "ephemeral",
      });
      const signedC = await signDeviceCommand(c, pair.privateKey);
      const validC = await (keyringRef.current?.verify(signedC) ?? Promise.resolve(false));
      acceptCommand(fleet[0], signedC, 0, validC);
      tickDevice(fleet[0], 60, { optedOut: true });
    }
    if (fleet[1]) {
      keyringRef.current?.register(fleet[1].id, "ephemeral", pair.publicKey);
      const c = makeCommand({
        deviceId: fleet[1].id,
        eventId: "EXCEPTION-OFFLINE",
        nonce: "N-OFFLINE",
        action: "BATTERY_SWITCH",
        startAt: 0,
        endAt: 900,
        expiresAt: 300,
        issuedAt: 0,
        policyVersion: DEVICE_POLICY_VERSION,
        keyId: "ephemeral",
      });
      const signedC = await signDeviceCommand(c, pair.privateKey);
      const validC = await (keyringRef.current?.verify(signedC) ?? Promise.resolve(false));
      acceptCommand(fleet[1], signedC, 0, validC);
      for (let t = 60; t <= 960; t += 60) tickDevice(fleet[1], t, { cloudConnected: false });
    }
    setExceptions(
      "1 household opt-out handled · 1 device completed locally through cloud loss with buffered telemetry",
    );
    setDevice({ ...d, bufferedTelemetry: [...d.bufferedTelemetry] });
    setClock(1260);
    setResult(
      last.status +
        " · " +
        last.reason +
        " · SOC " +
        d.soc.toFixed(2) +
        " · safe return " +
        d.state,
    );
    setRan(true);
  };
  const killSwitch = async () => {
    if (!pair) return;
    const d = initialDevice();
    const c = makeCommand({
      deviceId: d.id,
      eventId: "SIGNED-KILL",
      nonce: "N-KILL-SIGNED",
      action: "KILL_SWITCH",
      startAt: 0,
      endAt: 60,
      expiresAt: 300,
      issuedAt: 0,
      policyVersion: DEVICE_POLICY_VERSION,
      keyId: "ephemeral",
    });
    keyringRef.current?.register(d.id, "ephemeral", pair.publicKey);
    const signed = await signDeviceCommand(c, pair.privateKey);
    const valid = await (keyringRef.current?.verify(signed) ?? Promise.resolve(false));
    const ack = acceptCommand(d, signed, 0, valid);
    const returned = d.returnAt ?? 60;
    tickDevice(d, returned);
    setDevice({ ...d });
    setClock(returned);
    setResult(ack.reason + " · staggered return in " + returned + "s · " + d.state);
    setSignature(valid ? "Kill-switch signature verified" : "Signature invalid");
  };
  const resetDevice = () => {
    const d = { ...device };
    localReset(d);
    setDevice(d);
    setResult("Local reset completed · " + d.state);
  };
  const optout = () => {
    const d = initialDevice();
    const c = makeCommand({
      deviceId: d.id,
      eventId: "OPT-OUT",
      nonce: "N-OPT",
      action: "BATTERY_SWITCH",
      startAt: 0,
      endAt: 1200,
      expiresAt: 300,
      issuedAt: 0,
      policyVersion: DEVICE_POLICY_VERSION,
      keyId: "demo",
    });
    acceptCommand(d, c, 0, true);
    const x = tickDevice(d, 60, { optedOut: true });
    setDevice({ ...d });
    setClock(60);
    setResult("Household override · " + x?.reason + " · staggered return");
    setExceptions("Household opt-out injected on first local tick");
  };
  const cloudLoss = () => {
    const d = initialDevice();
    const c = makeCommand({
      deviceId: d.id,
      eventId: "OFFLINE",
      nonce: "N-OFF",
      action: "BATTERY_SWITCH",
      startAt: 0,
      endAt: 900,
      expiresAt: 300,
      issuedAt: 0,
      policyVersion: DEVICE_POLICY_VERSION,
      keyId: "demo",
    });
    acceptCommand(d, c, 0, true);
    for (let t = 60; t <= 960; t += 60) tickDevice(d, t, { cloudConnected: false });
    setDevice({ ...d, bufferedTelemetry: [...d.bufferedTelemetry] });
    setClock(960);
    setResult("Cloud loss · " + d.bufferedTelemetry.length + " buffered samples · " + d.state);
    setExceptions("Cloud loss injected; device completed its accepted event locally");
  };
  const reset = () => {
    setStep(0);
    setDevice(initialDevice());
    setClock(0);
    setRan(false);
    setResult("No event dispatched");
  };
  const json = JSON.stringify(
    { seed: DEVICE_SEED, provenance: "EMULATED", simulatedSeconds: clock, cases: faults },
    null,
    2,
  );
  const csv = [
    "id,fault,expected,observed,pass,seed,simulated_seconds",
    ...faults.map((f) =>
      [
        f.id,
        '"\u0022' + (DEVICE_FAULT_CASES.find((x) => x.id === f.id)?.fault ?? "") + "\u0022",
        "\u0022" + f.expected + "\u0022",
        "\u0022" + f.observed + "\u0022",
        f.passed,
        DEVICE_SEED,
        clock,
      ].join(","),
    ),
  ].join("\n");
  const timing = new EmulatedTransport(DEVICE_SEED).transmit(3);
  return (
    <main className="page-container proof-page">
      <PageHeader
        eyebrow="EMULATED · EDGE DEVICE PROOF"
        title="Proof Lab"
        description="Deterministic software device emulator, signed commands, local safety checks and repeatable fault injection."
        what="No inverter, OEM cloud or DISCOM system is connected. WebCrypto signatures are real cryptographic operations over emulated commands; device behaviour is EMULATED, not hardware-validated."
      />
      <div className="proof-status-grid">
        <div className="proof-status">
          <span>Evidence level</span>
          <b>
            <ProvenanceBadge kind="EMULATED" /> Device logic runs in software; not
            hardware-validated.
          </b>
        </div>
        <div className="proof-status">
          <span>Gate 0</span>
          <b className="proof-danger">NOT PASSED · no OEM-confirmed inverter model</b>
        </div>
        <div className="proof-status">
          <span>Hardware-in-the-loop</span>
          <b>Not started · {GATE0_MODEL}</b>
        </div>
      </div>
      <Panel
        title="Three-minute repeatable proof"
        subtitle={`Fixed seed ${DEVICE_SEED} · emulated clock ${clock}s · step ${step + 1}/8`}
      >
        <div className="proof-step">
          <b>{String(step + 1).padStart(2, "0")}</b>
          <div>
            <h3>{demoSteps[step]?.[0]}</h3>
            <p>{demoSteps[step]?.[1]}</p>
          </div>
        </div>
        <div className="proof-progress">
          <span style={{ width: ((step + 1) / 8) * 100 + "%" }} />
        </div>
        <div className="proof-actions">
          <button
            className="btn btn-primary"
            disabled={!pair}
            onClick={() => {
              setStep(0);
              void run();
            }}
          >
            Run proof
          </button>
          <button
            className="btn btn-secondary"
            disabled={!step}
            onClick={() => setStep((x) => Math.max(0, x - 1))}
          >
            <ArrowLeft size={14} /> Back
          </button>
          <button className="btn btn-secondary" onClick={reset}>
            <RotateCcw size={14} /> Reset
          </button>
          <button
            className="btn btn-primary"
            disabled={step === 7}
            onClick={() => setStep((x) => Math.min(7, x + 1))}
          >
            Next <ArrowRight size={14} />
          </button>
        </div>
      </Panel>
      <Panel
        title="Gate 0 capability matrix"
        subtitle="Emulator capability is not OEM confirmation; no model is confirmed."
      >
        <div className="table-scroll gate0-matrix-scroll">
          <table className="proof-table gate0-matrix">
            <thead>
              <tr>
                <th>Capability</th>
                <th>This emulator</th>
                {GATE0_MODELS.map((model) => (
                  <th key={model.id}>{model.name}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {GATE0_ROWS.map((row) => (
                <tr key={row.id}>
                  <td>
                    {row.capability}
                    {row.critical && (
                      <small className="critical-row">CRITICAL · used by Gate 0 decision</small>
                    )}
                  </td>
                  <td>
                    <span className={"capability " + row.emulator.toLowerCase()}>
                      {row.emulator}
                    </span>
                  </td>
                  {GATE0_MODELS.map((model) => (
                    <td key={model.id}>
                      <span className="capability unverified">UNVERIFIED</span>
                      {model.evidence
                        .filter(
                          (e) =>
                            e.sourceId &&
                            ((row.id === "charge-current-limit" &&
                              /Zelio|Smart Pro|Li-Smart/i.test(e.quote)) ||
                              (row.id === "forced-battery-mode" &&
                                /Zelio|Smart Pro|Li-Smart/i.test(e.quote))),
                        )
                        .map((e) => (
                          <small key={e.sourceId}>PUBLISHED footnote: {e.quote}</small>
                        ))}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="gate0-candidates">
          <h4>Critical decision mapping</h4>
          <ul className="proof-gaps">
            {GATE0_CRITICAL_ROW_MAP.map(([id, label]) => (
              <li key={id}>
                <b>{id}</b> → {label}
              </li>
            ))}
          </ul>
          <h4>OEM outreach tracker · team-maintained in GitHub</h4>
          <div className="table-scroll">
            <table className="proof-table gate0-model-table">
              <thead>
                <tr>
                  <th>Candidate</th>
                  <th>Stage</th>
                  <th>Date</th>
                  <th>Team note</th>
                  <th>Open unknowns</th>
                </tr>
              </thead>
              <tbody>
                {GATE0_MODELS.map((model) => (
                  <tr key={model.id}>
                    <td>
                      <b>{model.name}</b>
                    </td>
                    <td>{model.outreach.stage}</td>
                    <td>{model.outreach.date || "—"}</td>
                    <td>{model.outreach.note || "—"}</td>
                    <td>{model.unknowns.join("; ")}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <h4>Published public evidence · does not change UNVERIFIED status</h4>
          <ul className="proof-gaps">
            {GATE0_MODELS.flatMap((model) =>
              model.evidence.map((evidence) => {
                const source = sourceById[evidence.sourceId as keyof typeof sourceById];
                return (
                  <li key={evidence.sourceId}>
                    <b>PUBLISHED</b> · {model.name}: {evidence.quote}{" "}
                    {source?.url ? (
                      <a href={source.url} target="_blank" rel="noreferrer">
                        Source
                      </a>
                    ) : (
                      evidence.sourceId
                    )}
                  </li>
                );
              }),
            )}
          </ul>
        </div>
        <div className="proof-callout">
          <b>Tier A go / no-go</b>
          <p>
            Tier A economics depend on remote forced battery mode while mains is healthy, metered
            telemetry and remote charge-current limiting. If a model lacks forced battery mode, Tier
            A Battery-Switch fails for that model: fall back to Tier B (retrofit relay, about ₹1,800
            per home, Battery-Switch only) or a restoration-only service.
          </p>
          <p>
            Gate 0: <b>{gateStatus}</b>. No OEM model, warranty or firmware access has been
            confirmed.
          </p>
        </div>
      </Panel>
      <div className="proof-two-col">
        <Panel
          title="Restoration sequence"
          subtitle="Outage → restoration → jitter → current-limited recharge · EMULATED"
        >
          <label className="proof-toggle">
            <input type="checkbox" checked={fresh} onChange={(e) => setFresh(e.target.checked)} />{" "}
            Transformer reading fresh{" "}
            <span>{fresh ? "Advisory cap applied" : "Stale advisory ignored"}</span>
          </label>
          <div className="chart-wrap proof-chart">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={restoration}>
                <CartesianGrid strokeDasharray="3 3" />
                <XAxis dataKey="minute" unit="m" />
                <YAxis />
                <Tooltip />
                <Line dataKey="current" name="Charge current (A)" stroke="#009E4D" />
                <Line dataKey="soc" name="SOC (%)" stroke="#2F7FB5" />
                <Line dataKey="grid" name="Grid draw (W)" stroke="#E39B1B" />
              </LineChart>
            </ResponsiveContainer>
          </div>
          <p className="small-note">
            Uses shared Smart Recharge charger-tier logic. Stale cloud advice is ignored; local
            current limits remain authoritative.
          </p>
        </Panel>
        <Panel title="Battery-Switch event" subtitle="15–30 minutes · mains healthy · no export">
          <div className="proof-kpis">
            <div>
              <small>Device</small>
              <b>{device.id}</b>
            </div>
            <div>
              <small>State</small>
              <b>{device.state}</b>
            </div>
            <div>
              <small>Before SOC</small>
              <b>{(baseline.soc * 100).toFixed(1)}%</b>
            </div>
            <div>
              <small>Projected post-event SOC</small>
              <b>{(projected.projectedSOC * 100).toFixed(1)}%</b>
            </div>
            <div>
              <small>After SOC</small>
              <b>{(device.soc * 100).toFixed(1)}%</b>
            </div>
            <div>
              <small>Local reserve</small>
              <b>{(device.reserveFloor * 100).toFixed(0)}%</b>
            </div>
            <div>
              <small>Backed load</small>
              <b>{device.backedLoadW} W</b>
            </div>
            <div>
              <small>Delivered energy</small>
              <b>{device.deliveredKWh.toFixed(3)} kWh</b>
            </div>
          </div>
          <p className="small-note">{signature}</p>
          <p className="small-note">{result}</p>
          <p className="small-note">{exceptions}</p>
          <div className="proof-actions">
            <button className="btn btn-primary" disabled={!pair} onClick={() => void run()}>
              <Zap size={14} /> Sign & run 20-min event
            </button>
            <button className="btn btn-secondary" onClick={optout}>
              Opt out
            </button>
            <button className="btn btn-secondary" onClick={cloudLoss}>
              <WifiOff size={14} /> Cloud loss
            </button>
            <button
              className="btn btn-secondary"
              disabled={!pair}
              onClick={() => void killSwitch()}
            >
              Signed kill switch
            </button>
            <button
              className="btn btn-secondary"
              disabled={!device.lockedOut}
              onClick={resetDevice}
            >
              Local reset
            </button>
          </div>
          <div className="proof-chart">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={eventTrajectory}>
                <CartesianGrid strokeDasharray="3 3" />
                <XAxis dataKey="minute" unit="m" />
                <YAxis domain={[50, 100]} />
                <Tooltip />
                <Line dataKey="soc" name="Emulated SOC trajectory" stroke="#009E4D" dot={false} />
                <Line
                  dataKey="projected"
                  name="Projected post-event SOC"
                  stroke="#2F7FB5"
                  strokeDasharray="5 4"
                  dot={false}
                />
                <Line
                  dataKey="reserve"
                  name="Household reserve"
                  stroke="#C8423F"
                  strokeDasharray="3 3"
                  dot={false}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
          <p className="small-note">
            Reserve Guard runs before acceptance and each tick. Household reserve is local and
            cannot be lowered remotely.
          </p>
        </Panel>
      </div>
      <Panel
        title="Device state machine"
        subtitle="One exported transition table drives the emulator and this view."
      >
        <div className="proof-state-diagram">
          {DEVICE_TRANSITIONS.map((x, i) => (
            <div
              key={i}
              className={x.from === device.state || x.to === device.state ? "active" : ""}
            >
              <span>{x.from}</span>
              <small>{x.event} →</small>
              <span>{x.to}</span>
            </div>
          ))}
        </div>
        <p className="small-note">
          Current state: <b>{device.state}</b>.
        </p>
      </Panel>
      <Panel
        title="Fault-injection suite"
        subtitle="Same 15 case definitions drive Vitest and this page. Fixed seed; deterministic observations."
      >
        <div className="proof-actions">
          <button className="btn btn-primary" onClick={() => setRan(true)}>
            Run all
          </button>
          <button
            className="btn btn-secondary"
            onClick={() => save("kumbhakarna-proof-log.json", json, "application/json")}
          >
            <Download size={14} /> JSON
          </button>
          <button
            className="btn btn-secondary"
            onClick={() => save("kumbhakarna-proof-log.csv", csv, "text/csv;charset=utf-8")}
          >
            <Download size={14} /> CSV
          </button>
        </div>
        <div className="table-scroll">
          <table className="proof-table">
            <thead>
              <tr>
                <th>Case</th>
                <th>Fault injected</th>
                <th>Expected</th>
                <th>Observed</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {faults.map((f) => (
                <tr key={f.id}>
                  <td>{f.id}</td>
                  <td>{DEVICE_FAULT_CASES.find((x) => x.id === f.id)?.fault}</td>
                  <td>{f.expected}</td>
                  <td>
                    {f.observed}
                    <small>{f.log}</small>
                  </td>
                  <td>
                    <span
                      className={"capability " + (ran && f.passed ? "supported" : "unverified")}
                    >
                      {ran ? (f.passed ? "PASS" : "FAIL") : "READY"}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="small-note">
          {ran ? faults.filter((f) => f.passed).length + "/15 cases passing" : "Ready to run"} ·
          EMULATED, not hardware validation.
        </p>
      </Panel>
      <Panel
        title="Responsibility matrix"
        subtitle="A = accountable · R = responsible · C = consulted"
      >
        <div className="table-scroll">
          <table className="proof-table">
            <thead>
              <tr>
                <th>Activity</th>
                <th>DERMS / utility</th>
                <th>Kumbhakarna cloud</th>
                <th>Device firmware</th>
                <th>Household</th>
              </tr>
            </thead>
            <tbody>
              {responsibilities.map((r) => (
                <tr key={r[0]}>
                  {r.map((v, i) => (
                    <td key={i}>{v}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Panel>
      <Panel
        title="Emulated link timing"
        subtitle="Emulator timing from an assumed link model, not device latency; no SLA claimed."
      >
        <div className="proof-kpis">
          <div>
            <small>Issued</small>
            <b>0 s</b>
          </div>
          <div>
            <small>Received</small>
            <b>{timing.receivedAt} s</b>
          </div>
          <div>
            <small>Delay</small>
            <b>{timing.delaySeconds} s</b>
          </div>
          <div>
            <small>Acknowledged</small>
            <b>{timing.delivered ? "delivered" : "missed"}</b>
          </div>
        </div>
        <p className="small-note">Seed {DEVICE_SEED}. No latency SLA is claimed.</p>
      </Panel>
      <Panel title="Known gaps">
        <ul className="proof-gaps">
          <li>Real inverter control and OEM firmware/API access.</li>
          <li>Real transformer data and field-meter reconciliation.</li>
          <li>OpenADR 2.0b / IEEE 2030.5 conformance; no standards compliance claimed.</li>
          <li>Measured latency, cyber certification and IEC 62443 assessment.</li>
          <li>
            CEA / BIS / DPDP review, household consent operations and DISCOM settlement rules.
          </li>
        </ul>
      </Panel>
    </main>
  );
}
