import {
  acceptCommand,
  makeCommand,
  tickDevice,
  DEVICE_POLICY_VERSION,
  type DeviceCommand,
  type DeviceResponse,
} from "./device";
import { createSessionKeyPair, signDeviceCommand, EmulatedDeviceKeyring } from "./device-crypto";
import { FLEX_POWER_FACTOR } from "./flex";
import {
  createPartialOffer,
  header,
  InMemoryContract,
  payable,
  type ContractMessages,
  type MeasuredResult,
  type OfferContext,
} from "./derms-contract";
export type TraceStep = {
  id: string;
  at: number;
  provenance: "EMULATED" | "SIMULATED";
  previousHash: string;
  hash: string;
  data: unknown;
};
export type AuditTrace = {
  auditTraceId: string;
  seed: number;
  requestId: string;
  notice: string;
  steps: TraceStep[];
  signatures: { deviceId: string; signature: string }[];
  messages: ContractMessages;
};
export function canonicalTrace(value: unknown): string {
  if (Array.isArray(value)) return "[" + value.map(canonicalTrace).join(",") + "]";
  if (value && typeof value === "object")
    return (
      "{" +
      Object.entries(value)
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([k, v]) => JSON.stringify(k) + ":" + canonicalTrace(v))
        .join(",") +
      "}"
    );
  return JSON.stringify(value);
}
async function hash(value: unknown, subtle: SubtleCrypto) {
  const bytes = await subtle.digest("SHA-256", new TextEncoder().encode(canonicalTrace(value)));
  return Array.from(new Uint8Array(bytes), (b) => b.toString(16).padStart(2, "0")).join("");
}
export async function verifyChain(
  steps: TraceStep[],
  subtle: SubtleCrypto = globalThis.crypto.subtle,
): Promise<{ valid: boolean; brokenAt: string | null }> {
  const ids = [
    "request",
    "eligibility",
    "signed-command",
    "execution",
    "exceptions",
    "telemetry",
    "verification",
    "settlement",
  ];
  let previous = "0".repeat(64),
    at = -1;
  if (steps.length !== 8) return { valid: false, brokenAt: "step-count" };
  for (const [i, step] of steps.entries()) {
    const { hash: stored, ...content } = step;
    if (
      step.id !== ids[i] ||
      step.at < at ||
      !Number.isFinite(step.at) ||
      !["EMULATED", "SIMULATED"].includes(step.provenance) ||
      step.previousHash !== previous ||
      (await hash(content, subtle)) !== stored
    )
      return { valid: false, brokenAt: step.id };
    previous = stored;
    at = step.at;
  }
  return { valid: true, brokenAt: null };
}
export async function runContractProof(
  seed = 2026,
  context: OfferContext = createPartialOffer(seed),
  pair?: CryptoKeyPair,
  subtle: SubtleCrypto = globalThis.crypto.subtle,
): Promise<AuditTrace> {
  const { request, offer, feederEvent } = context;
  // Rebuild to avoid mutating the shared Console offer's devices.
  const fleet = structuredClone(context.fleet),
    keys = pair ?? (await createSessionKeyPair(subtle)),
    keyring = new EmulatedDeviceKeyring();
  const contract = new InMemoryContract(request, offer),
    confirm = { ...header(request.requestId), confirmedKVA: offer.firmKVA_P90, at: 60 };
  contract.confirm(confirm);
  const cancel = {
    ...header(request.requestId),
    at: 120,
    reason: "User cancellation example (not applied in completed trace)",
  };
  const signatures: AuditTrace["signatures"] = [],
    commands: Omit<DeviceCommand, "signature">[] = [],
    acks: DeviceResponse[] = [],
    samples: unknown[] = [];
  const counts: Record<string, number> = {};
  const held = new Set(
    offer.eligibleDevices.slice(-Math.ceil(offer.eligibleDevices.length * offer.holdoutShare)),
  );
  let remaining = offer.firmKVA_P90 * 1000 * FLEX_POWER_FACTOR;
  contract.advance("DISPATCHING", 120);
  for (const d of fleet) {
    if (held.has(d.id) || remaining <= 0) continue;
    const cap = Math.min(d.backedLoadW, remaining);
    const unsigned = makeCommand({
      deviceId: d.id,
      eventId: request.requestId,
      nonce: request.requestId + ":" + d.id,
      action: "BATTERY_SWITCH",
      startAt: request.window.start,
      endAt: request.window.end,
      expiresAt: 900,
      issuedAt: 120,
      policyVersion: DEVICE_POLICY_VERSION,
      keyId: "ephemeral",
      powerCapW: cap,
    });
    keyring.register(d.id, "ephemeral", keys.publicKey);
    const signed = await signDeviceCommand(unsigned, keys.privateKey, subtle);
    const ack = acceptCommand(d, signed, 120, await keyring.verify(signed, subtle));
    const { signature, ...command } = signed;
    commands.push(command);
    signatures.push({ deviceId: d.id, signature });
    acks.push(ack);
    counts[ack.reason] = (counts[ack.reason] ?? 0) + 1;
    if (ack.status === "ACCEPTED") remaining -= cap;
  }
  const active = fleet.filter((d) => d.event !== null);
  contract.advance("ACTIVE", request.window.start, counts);
  const exceptions = [
    "EMULATED household opt-out: " + (active[0]?.id ?? "none"),
    "EMULATED device connectivity loss: " + (active[1]?.id ?? "none"),
  ];
  for (let t = request.window.start; t <= request.window.end + 60; t += 60) {
    for (const [i, d] of active.entries()) {
      const response = tickDevice(d, t, {
        ...(i === 0 && t >= request.window.start + 60 ? { optedOut: true } : {}),
        ...(i === 1 && t >= request.window.start + 60 ? { cloudConnected: false } : {}),
      });
      if (response) {
        counts[response.reason] = (counts[response.reason] ?? 0) + 1;
        acks.push(response);
      }
      samples.push({
        deviceId: d.id,
        at: t,
        telemetry: { ...d.lastTelemetry },
        deliveredKWh: d.deliveredKWh,
      });
    }
    // Yield without introducing wall-clock time into the engine.
    await Promise.resolve();
  }
  const deviceMeteredKVA =
    active.reduce((s, d) => s + d.deliveredKWh, 0) /
    ((request.window.end - request.window.start) / 3600) /
    FLEX_POWER_FACTOR;
  const scale =
    feederEvent.deliveredTrueKVA > 0 ? deviceMeteredKVA / feederEvent.deliveredTrueKVA : 0;
  const smartMeterCheckKVA = Math.max(0, feederEvent.smartMeterCheckKVA * scale),
    holdoutEstimateKVA =
      feederEvent.holdoutEstimateKVA === null
        ? null
        : Math.max(0, feederEvent.holdoutEstimateKVA * scale),
    holdoutCI = feederEvent.holdoutCI === null ? null : feederEvent.holdoutCI * scale;
  const verifiedKVA = Math.min(
    deviceMeteredKVA,
    smartMeterCheckKVA,
    holdoutEstimateKVA ?? deviceMeteredKVA,
  );
  const auditTraceId = "TRACE-" + request.requestId;
  const measured: MeasuredResult = {
    ...header(request.requestId),
    deviceMeteredKVA,
    smartMeterCheckKVA,
    holdoutEstimateKVA,
    holdoutCI,
    emulatedTransformerMeterDeltaKVA: deviceMeteredKVA,
    verifiedKVA,
    committedKVA: contract.status.committedKVA,
    exceptions,
    settlement: {
      payableKVA: payable(contract.status.committedKVA, verifiedKVA),
      provenance: "TEAM MODEL",
      approval: "SUBJECT TO DISCOM AGREEMENT",
    },
    auditTraceId,
  };
  contract.advance("COMPLETED", request.window.end + 60, counts);
  const payloads: { id: string; at: number; provenance: TraceStep["provenance"]; data: unknown }[] =
    [
      { id: "request", at: 0, provenance: "SIMULATED", data: request },
      { id: "eligibility", at: 60, provenance: "SIMULATED", data: { offer, confirm } },
      {
        id: "signed-command",
        at: 120,
        provenance: "EMULATED",
        data: {
          commands,
          signatureVerification:
            "ECDSA P-256 / SHA-256 verified; signature bytes stored separately",
        },
      },
      {
        id: "execution",
        at: 600,
        provenance: "EMULATED",
        data: { acceptances: acks.filter((a) => a.at === 120), committedKVA: confirm.confirmedKVA },
      },
      {
        id: "exceptions",
        at: 660,
        provenance: "EMULATED",
        data: {
          exceptions,
          reasonCodes: acks.filter((a) => a.reason === "HOUSEHOLD_OVERRIDE"),
          connectivityLossDevice: active[1]?.id ?? null,
          bufferedSamples: active[1]?.bufferedTelemetry.length ?? 0,
        },
      },
      {
        id: "telemetry",
        at: 1860,
        provenance: "EMULATED",
        data: {
          samples,
          transformerMeter: {
            beforeKVA: feederEvent.dt.ratingKVA * feederEvent.dt.preLoad,
            afterKVA: feederEvent.dt.ratingKVA * feederEvent.dt.preLoad - deviceMeteredKVA,
            deltaKVA: deviceMeteredKVA,
            notice: "Emulated aggregate meter, not an independent validation source",
          },
        },
      },
      {
        id: "verification",
        at: 1860,
        provenance: "SIMULATED",
        data: {
          ...measured,
          assumption:
            "Feeder smart-meter / holdout estimates and CI scaled to device energy delivery; synthetic cross-checks, not independent field meters.",
        },
      },
      {
        id: "settlement",
        at: 1860,
        provenance: "SIMULATED",
        data: {
          status: contract.status,
          settlement: measured.settlement,
          systemOfRecord:
            "DERMS committed capacity; Kumbhakarna delivery report; DISCOM meter reconciliation pending",
        },
      },
    ];
  const steps: TraceStep[] = [];
  let previousHash = "0".repeat(64);
  for (const payload of payloads) {
    const content = { ...payload, previousHash };
    const digest = await hash(content, subtle);
    steps.push({ ...content, hash: digest });
    previousHash = digest;
  }
  return {
    auditTraceId,
    seed,
    requestId: request.requestId,
    notice:
      "EMULATED / SIMULATED software-only. Signature bytes excluded from deterministic hash chain; not a trusted timestamp or external attestation.",
    steps,
    signatures,
    messages: {
      FlexRequest: request,
      FlexOffer: offer,
      Confirm: confirm,
      Cancel: cancel,
      Status: contract.status,
      MeasuredResult: measured,
    },
  };
}
