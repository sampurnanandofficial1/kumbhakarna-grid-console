import { FLEX_POWER_FACTOR, DEFAULT_FLEX, runFlexEvents, reserveGuard } from "./flex";
import { buildDemoFeeder, runConsoleEvent, type ConsoleEvent } from "./feeder";
import { buildEmulatedFleet, type DeviceRuntime } from "./device";

export const CONTRACT_VERSION = "kumbhakarna-flex-api/0.1" as const;
export const STANDARDS_NOTICE =
  "Field names are designed so they can later map to OpenADR 2.0b / IEEE 2030.5; no standards compliance is claimed until conformance is tested.";
export type Envelope = {
  version: typeof CONTRACT_VERSION;
  requestId: string;
  standardsNotice: typeof STANDARDS_NOTICE;
};
export type FlexRequest = Envelope & {
  issuedAt: number;
  transformerId: string;
  feederId: string;
  requestedKVA: number;
  requestedKW: number;
  window: { start: number; end: number };
  priority: "NORMAL" | "HIGH";
  constraints: { minNoticeMin: number; maxDurationMin: number };
  responseBy: number;
};
export type FlexOffer = Envelope & {
  decision: "FULL" | "PARTIAL" | "DECLINED";
  firmKVA_P90: number;
  expectedKVA_P50: number;
  eligibleDevices: string[];
  exclusions: { optOut: number; comms: number; batteryHealth: number; reserveGuard: number };
  holdoutShare: number;
  validUntil: number;
  assumptions: string[];
};
export type Confirm = Envelope & { confirmedKVA: number; at: number };
export type Cancel = Envelope & { at: number; reason: string };
export type Status = Envelope & {
  state: "OFFERED" | "CONFIRMED" | "DISPATCHING" | "ACTIVE" | "COMPLETED" | "CANCELLED" | "FAILED";
  at: number;
  committedKVA: number;
  acknowledgements: Record<string, number>;
};
export type MeasuredResult = Envelope & {
  deviceMeteredKVA: number;
  smartMeterCheckKVA: number;
  holdoutEstimateKVA: number | null;
  holdoutCI: number | null;
  emulatedTransformerMeterDeltaKVA: number;
  verifiedKVA: number;
  committedKVA: number;
  exceptions: string[];
  settlement: {
    payableKVA: number;
    provenance: "TEAM MODEL";
    approval: "SUBJECT TO DISCOM AGREEMENT";
  };
  auditTraceId: string;
};
export type ContractMessages = {
  FlexRequest: FlexRequest;
  FlexOffer: FlexOffer;
  Confirm: Confirm;
  Cancel: Cancel;
  Status: Status;
  MeasuredResult: MeasuredResult;
};
const object = (x: unknown): x is Record<string, unknown> =>
  !!x && typeof x === "object" && !Array.isArray(x);
const num = (x: unknown): x is number => typeof x === "number" && Number.isFinite(x) && x >= 0;
const str = (x: unknown): x is string => typeof x === "string" && x.trim().length > 0;
const strings = (x: unknown): x is string[] => Array.isArray(x) && x.every(str);
const envelope = (x: Record<string, unknown>) =>
  x["version"] === CONTRACT_VERSION &&
  str(x["requestId"]) &&
  x["standardsNotice"] === STANDARDS_NOTICE;
const fields = (x: Record<string, unknown>, names: string[]) => names.every((k) => num(x[k]));
export function validateRequest(x: unknown): x is FlexRequest {
  if (
    !object(x) ||
    !envelope(x) ||
    !fields(x, ["issuedAt", "requestedKVA", "requestedKW", "responseBy"]) ||
    !str(x["transformerId"]) ||
    !/^DT-\d{4}$/.test(x["transformerId"]) ||
    x["feederId"] !== x["transformerId"] ||
    !["NORMAL", "HIGH"].includes(String(x["priority"]))
  )
    return false;
  const w = x["window"],
    c = x["constraints"];
  if (
    !object(w) ||
    !object(c) ||
    !fields(w, ["start", "end"]) ||
    !fields(c, ["minNoticeMin", "maxDurationMin"])
  )
    return false;
  const issued = x["issuedAt"] as number,
    start = w["start"] as number,
    end = w["end"] as number;
  return (
    (x["requestedKVA"] as number) > 0 &&
    Math.abs((x["requestedKW"] as number) - (x["requestedKVA"] as number) * FLEX_POWER_FACTOR) <
      1e-8 &&
    start >= issued + (c["minNoticeMin"] as number) * 60 &&
    end > start &&
    end - start <= (c["maxDurationMin"] as number) * 60 &&
    (x["responseBy"] as number) >= issued &&
    (x["responseBy"] as number) <= start
  );
}
export function validateOffer(x: unknown): x is FlexOffer {
  if (
    !object(x) ||
    !envelope(x) ||
    !fields(x, ["firmKVA_P90", "expectedKVA_P50", "holdoutShare", "validUntil"]) ||
    !strings(x["eligibleDevices"]) ||
    !strings(x["assumptions"]) ||
    !object(x["exclusions"]) ||
    !fields(x["exclusions"], ["optOut", "comms", "batteryHealth", "reserveGuard"])
  )
    return false;
  const firm = x["firmKVA_P90"] as number;
  return (
    ["FULL", "PARTIAL", "DECLINED"].includes(String(x["decision"])) &&
    (x["holdoutShare"] as number) < 1 &&
    (x["expectedKVA_P50"] as number) >= firm &&
    new Set(x["eligibleDevices"]).size === x["eligibleDevices"].length &&
    (x["decision"] === "DECLINED" ? firm === 0 : firm > 0 && x["eligibleDevices"].length > 0)
  );
}
export const validateConfirm = (x: unknown): x is Confirm =>
  object(x) &&
  envelope(x) &&
  fields(x, ["confirmedKVA", "at"]) &&
  (x["confirmedKVA"] as number) > 0;
export const validateCancel = (x: unknown): x is Cancel =>
  object(x) && envelope(x) && num(x["at"]) && str(x["reason"]);
export const validateStatus = (x: unknown): x is Status =>
  object(x) &&
  envelope(x) &&
  fields(x, ["at", "committedKVA"]) &&
  ["OFFERED", "CONFIRMED", "DISPATCHING", "ACTIVE", "COMPLETED", "CANCELLED", "FAILED"].includes(
    String(x["state"]),
  ) &&
  object(x["acknowledgements"]) &&
  Object.values(x["acknowledgements"]).every((v) => num(v) && Number.isInteger(v));
export function validateResult(x: unknown): x is MeasuredResult {
  if (
    !object(x) ||
    !envelope(x) ||
    !fields(x, [
      "deviceMeteredKVA",
      "smartMeterCheckKVA",
      "emulatedTransformerMeterDeltaKVA",
      "verifiedKVA",
      "committedKVA",
    ]) ||
    !strings(x["exceptions"]) ||
    !str(x["auditTraceId"]) ||
    !object(x["settlement"])
  )
    return false;
  const s = x["settlement"];
  return (
    (x["holdoutEstimateKVA"] === null || num(x["holdoutEstimateKVA"])) &&
    (x["holdoutCI"] === null || num(x["holdoutCI"])) &&
    s["provenance"] === "TEAM MODEL" &&
    s["approval"] === "SUBJECT TO DISCOM AGREEMENT" &&
    s["payableKVA"] === payable(x["committedKVA"] as number, x["verifiedKVA"] as number)
  );
}
export function payable(committed: number, verified: number) {
  if (!num(committed) || !num(verified)) throw new Error("Invalid capacity");
  return Math.min(committed, verified);
}
export const header = (requestId: string): Envelope => ({
  version: CONTRACT_VERSION,
  requestId,
  standardsNotice: STANDARDS_NOTICE,
});
export function demoRequest(seed = 2026): FlexRequest {
  return {
    ...header("DERMS-" + seed),
    issuedAt: 0,
    transformerId: "DT-0412",
    feederId: "DT-0412",
    requestedKVA: 15,
    requestedKW: 15 * FLEX_POWER_FACTOR,
    window: { start: 600, end: 1800 },
    priority: "HIGH",
    constraints: { minNoticeMin: 10, maxDurationMin: 30 },
    responseBy: 300,
  };
}
export type OfferContext = {
  request: FlexRequest;
  offer: FlexOffer;
  fleet: DeviceRuntime[];
  feederEvent: ConsoleEvent;
};
export function createPartialOffer(seed = 2026): OfferContext {
  const request = demoRequest(seed),
    original = buildDemoFeeder(seed).find((d) => d.id === request.transformerId)!;
  // An explicit synthetic enrolment preset, not a change to the feeder or model defaults.
  const dt = { ...original, homes: 332, inverterShare: 0.5, enrolment: 0.25 };
  const capacity = runFlexEvents({
    ...DEFAULT_FLEX,
    homes: dt.homes,
    inverterShare: dt.inverterShare,
    enrolment: dt.enrolment,
    events: 200,
    seed,
  });
  dt.firmP90KVA = capacity.p90FirmKVA;
  const feederEvent = runConsoleEvent({
    dt,
    requestedKVA: 15,
    time: "18:45",
    durationMin: 30,
    holdoutPct: 10,
    reserveFloor: 0.65,
    p90OutageHours: 1,
    criticalBackup: false,
    optOutNext: false,
    endStrategy: "Staggered deferred",
    sequence: seed,
  });
  const fleet = buildEmulatedFleet(dt, seed);
  const eligible = fleet.filter(
    (d) => reserveGuard(d.soc, d.backedLoadW / 1000, 1, 1, 20, d.reserveFloor, 1).eligible,
  );
  const deviceCap =
    eligible.reduce((s, d) => s + d.backedLoadW / 1000 / FLEX_POWER_FACTOR, 0) * 0.9;
  const firm = Math.max(
    0,
    Math.min(request.requestedKVA, capacity.p90FirmKVA, feederEvent.eligibleNowKVA, deviceCap),
  );
  const ex = feederEvent.rows.filter((r) => r.group === "ineligible");
  const offer: FlexOffer = {
    ...header(request.requestId),
    decision: firm === 0 ? "DECLINED" : firm < request.requestedKVA ? "PARTIAL" : "FULL",
    firmKVA_P90: firm,
    expectedKVA_P50: Math.max(
      firm,
      Math.min(capacity.averageKVA, feederEvent.eligibleNowKVA, deviceCap),
    ),
    eligibleDevices: eligible.map((d) => d.id),
    exclusions: {
      optOut: ex.filter((r) => /opt/i.test(r.exclusion_reason)).length,
      comms: ex.filter((r) => /communication/i.test(r.exclusion_reason)).length,
      batteryHealth: ex.filter((r) => /health/i.test(r.exclusion_reason)).length,
      reserveGuard: ex.filter((r) => /reserve|critical|cap/i.test(r.exclusion_reason)).length,
    },
    holdoutShare: 0.1,
    validUntil: 300,
    assumptions: [
      "SIMULATED preset: 332 homes, 50% inverter share, 25% enrolment, seed " +
        seed +
        ", 200 events; unchanged engine parameters.",
      "SIMULATED feeder estimates use 30-min events; device execution is 20 min and checks local eligibility before signing.",
      "TEAM MODEL PF 0.87; behind-the-meter flexible demand (no export).",
      "SIMULATED 10% holdout; synthetic household-to-transformer mapping, not DISCOM records.",
      "Firm offer bounded by feeder P90, current feeder eligibility and device-local capacity after holdout.",
    ],
  };
  return { request, offer, fleet, feederEvent };
}
export class InMemoryContract {
  status: Status;
  constructor(
    readonly request: FlexRequest,
    readonly offer: FlexOffer,
  ) {
    if (
      !validateRequest(request) ||
      !validateOffer(offer) ||
      request.requestId !== offer.requestId ||
      offer.firmKVA_P90 > request.requestedKVA ||
      offer.validUntil > request.responseBy ||
      (offer.decision === "FULL") !== (offer.firmKVA_P90 === request.requestedKVA)
    )
      throw new Error("Invalid contract");
    this.status = {
      ...header(request.requestId),
      state: "OFFERED",
      at: 0,
      committedKVA: 0,
      acknowledgements: {},
    };
  }
  confirm(message: Confirm) {
    if (
      !validateConfirm(message) ||
      message.requestId !== this.request.requestId ||
      message.confirmedKVA !== this.offer.firmKVA_P90 ||
      message.at > this.offer.validUntil ||
      this.status.state !== "OFFERED"
    )
      throw new Error("Confirmation must match the valid offer");
    this.status = {
      ...this.status,
      state: "CONFIRMED",
      at: message.at,
      committedKVA: message.confirmedKVA,
    };
    return this.status;
  }
  cancel(message: Cancel) {
    if (!validateCancel(message) || message.requestId !== this.request.requestId)
      throw new Error("Invalid cancellation");
    this.status = { ...this.status, state: "CANCELLED", at: message.at };
    return this.status;
  }
  advance(
    state: "DISPATCHING" | "ACTIVE" | "COMPLETED" | "FAILED",
    at: number,
    acknowledgements: Record<string, number> = {},
  ) {
    const allowed: Record<string, string[]> = {
      CONFIRMED: ["DISPATCHING", "FAILED"],
      DISPATCHING: ["ACTIVE", "FAILED"],
      ACTIVE: ["COMPLETED", "FAILED"],
    };
    if (
      !allowed[this.status.state]?.includes(state) ||
      !num(at) ||
      at < this.status.at ||
      !Object.values(acknowledgements).every((v) => num(v) && Number.isInteger(v))
    )
      throw new Error("Invalid status transition");
    this.status = { ...this.status, state, at, acknowledgements };
    return this.status;
  }
}
// The schema view reads these descriptors and examples from the runtime's typed objects.
export const MESSAGE_DESCRIPTIONS: Record<keyof ContractMessages, string> = {
  FlexRequest:
    "Location-specific request; seconds on an emulated clock. feederId is a transformer-code alias only, not a real feeder mapping.",
  FlexOffer:
    "Conservative firm P90 bounded by local eligibility; DERMS sources the remaining request elsewhere.",
  Confirm: "DERMS system of record confirms exactly the offered firm capacity.",
  Cancel: "Permitted at any time; stops future dispatch and triggers local safe return if active.",
  Status: "Lifecycle and acknowledgement counts grouped by device reason.",
  MeasuredResult:
    "Kumbhakarna verification report; reconcile against DISCOM meter data in a future pilot. Settlement is a draft only.",
};
