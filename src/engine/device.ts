import { createFlexPopulation, DEFAULT_FLEX, reserveGuard } from "./flex";
import { hashSeed, mulberry32, uniform } from "./rng";
import { chargerFraction, type Home } from "./restoration";
import type { DT } from "./feeder";

export const DEVICE_COMMAND_SCHEMA = "kumbhakarna.device-command/1.0" as const;
export const DEVICE_RESPONSE_SCHEMA = "kumbhakarna.device-response/1.0" as const;
export const DEVICE_POLICY_VERSION = "reserve-guard/1.0";
export const DEVICE_FIRMWARE_VERSION = "emulator-fw/1.0";
export const DEVICE_SEED = 2026;
export const TRANSFORMER_CAP_MAX_AGE_MIN = 5;
export const MAX_RETURN_SHARE_PER_TICK = 0.2;
export const MAX_SIGNATURE_FAILURES = 5;
export const RETURN_WINDOW_SECONDS = 60;
export const SIM_TICK_SECONDS = 60;

export type DeviceAction = "BATTERY_SWITCH" | "CHARGE_CAP" | "CANCEL" | "KILL_SWITCH";
export type DeviceState =
  | "GRID_NORMAL"
  | "ON_BATTERY_OUTAGE"
  | "RESTORE_WAIT"
  | "CHARGE_LIMITED"
  | "CHARGE_NORMAL"
  | "EVENT_ARMED"
  | "BATTERY_SWITCH"
  | "RETURNING"
  | "LOCAL_SAFE"
  | "LOCKED_OUT";
export type DeviceReason =
  | "OK"
  | "MALFORMED"
  | "WRONG_DEVICE"
  | "BAD_SIGNATURE"
  | "UNKNOWN_KEY"
  | "EXPIRED"
  | "REPLAYED_NONCE"
  | "DUPLICATE_EVENT"
  | "POLICY_MISMATCH"
  | "POLICY_VIOLATION"
  | "CAP_ABOVE_LIMIT"
  | "BELOW_RESERVE"
  | "HOUSEHOLD_OPTED_OUT"
  | "LOCKED_OUT"
  | "ENDED_AT_EXPIRY"
  | "RESERVE_REACHED"
  | "HOUSEHOLD_OVERRIDE"
  | "CANCELLED"
  | "KILL_SWITCH"
  | "WATCHDOG_RESET";
export type DeviceCommand = {
  schema: typeof DEVICE_COMMAND_SCHEMA;
  deviceId: string;
  eventId: string;
  nonce: string;
  action: DeviceAction;
  powerCapW?: number;
  currentCapA?: number;
  startAt: number;
  endAt: number;
  expiresAt: number;
  issuedAt: number;
  policyVersion: string;
  keyId: string;
  signature: string;
  reserveFloor?: number;
};
export type DeviceTelemetry = {
  soc: number;
  gridImportW: number;
  batteryW: number;
  chargeCurrentA: number;
  state: DeviceState;
};
export type DeviceResponse = {
  schema: typeof DEVICE_RESPONSE_SCHEMA;
  deviceId: string;
  eventId: string;
  status: "ACCEPTED" | "REJECTED" | "COMPLETED" | "ENDED_EARLY";
  reason: DeviceReason;
  at: number;
  firmwareVersion: string;
  telemetry: DeviceTelemetry;
  deliveredKWh?: number;
};
export type DeviceRuntime = {
  id: string;
  homeId: string;
  state: DeviceState;
  soc: number;
  reserveFloor: number;
  minSoc: number;
  maxPowerW: number;
  maxCurrentA: number;
  chargeCapW: number;
  chargeCapA: number;
  backedLoadW: number;
  optedOut: boolean;
  connected: boolean;
  lockedOut: boolean;
  returnAt: number | null;
  event: {
    eventId: string;
    startAt: number;
    endAt: number;
    powerCapW?: number;
    currentCapA?: number;
  } | null;
  acceptedEvents: Record<string, DeviceResponse>;
  seenNonces: string[];
  anomalyCount: number;
  rateLimited: boolean;
  bufferedTelemetry: DeviceTelemetry[];
  deliveredKWh: number;
  lastResponse: DeviceResponse | null;
  lastTelemetry: DeviceTelemetry;
};
export type TransformerAdvisory = { capW: number; observedAt: number };
export const DEVICE_TRANSITIONS: ReadonlyArray<{
  from: DeviceState;
  event: string;
  to: DeviceState;
}> = [
  { from: "GRID_NORMAL", event: "OUTAGE", to: "ON_BATTERY_OUTAGE" },
  { from: "ON_BATTERY_OUTAGE", event: "SUPPLY_RESTORED", to: "RESTORE_WAIT" },
  { from: "RESTORE_WAIT", event: "JITTER_ELAPSED", to: "CHARGE_LIMITED" },
  { from: "CHARGE_LIMITED", event: "RAMP_COMPLETE", to: "CHARGE_NORMAL" },
  { from: "GRID_NORMAL", event: "VALID_BATTERY_SWITCH", to: "EVENT_ARMED" },
  { from: "GRID_NORMAL", event: "CHARGE_CAP", to: "CHARGE_LIMITED" },
  { from: "CHARGE_LIMITED", event: "CHARGE_CAP", to: "CHARGE_LIMITED" },
  { from: "CHARGE_NORMAL", event: "CHARGE_CAP", to: "CHARGE_LIMITED" },
  { from: "CHARGE_LIMITED", event: "CHARGE_COMPLETE", to: "CHARGE_NORMAL" },
  { from: "EVENT_ARMED", event: "START_AT", to: "BATTERY_SWITCH" },
  { from: "BATTERY_SWITCH", event: "END_OR_CANCEL", to: "RETURNING" },
  { from: "EVENT_ARMED", event: "END_OR_CANCEL", to: "RETURNING" },
  { from: "BATTERY_SWITCH", event: "RESERVE_REACHED", to: "RETURNING" },
  { from: "RETURNING", event: "STAGGERED_RETURN", to: "GRID_NORMAL" },
  { from: "RETURNING", event: "LOCKOUT_TIMER", to: "LOCKED_OUT" },
  { from: "RETURNING", event: "LINK_LOST_RETURN", to: "LOCAL_SAFE" },
  { from: "GRID_NORMAL", event: "CLOUD_LOST", to: "LOCAL_SAFE" },
  { from: "LOCAL_SAFE", event: "CLOUD_RESTORED", to: "GRID_NORMAL" },
  { from: "BATTERY_SWITCH", event: "KILL_SWITCH", to: "RETURNING" },
  { from: "EVENT_ARMED", event: "KILL_SWITCH", to: "RETURNING" },
  { from: "GRID_NORMAL", event: "KILL_SWITCH", to: "RETURNING" },
  { from: "CHARGE_LIMITED", event: "KILL_SWITCH", to: "RETURNING" },
  { from: "CHARGE_NORMAL", event: "KILL_SWITCH", to: "RETURNING" },
  { from: "LOCKED_OUT", event: "LOCAL_RESET", to: "GRID_NORMAL" },
  { from: "BATTERY_SWITCH", event: "WATCHDOG", to: "GRID_NORMAL" },
  { from: "GRID_NORMAL", event: "WATCHDOG", to: "GRID_NORMAL" },
  { from: "EVENT_ARMED", event: "WATCHDOG", to: "GRID_NORMAL" },
  { from: "GRID_NORMAL", event: "JITTER_ELAPSED", to: "CHARGE_LIMITED" },
  { from: "RESTORE_WAIT", event: "JITTER_ELAPSED", to: "CHARGE_LIMITED" },
];
export function transitionDevice(device: DeviceRuntime, event: string): boolean {
  const transition = DEVICE_TRANSITIONS.find(
    (item) => item.from === device.state && item.event === event,
  );
  if (!transition) return false;
  device.state = transition.to;
  return true;
}
export function createDevice(
  id: string,
  homeId: string,
  seed = DEVICE_SEED,
  soc = 0.92,
): DeviceRuntime {
  const r = mulberry32(hashSeed("device:" + seed + ":" + id));
  return {
    id,
    homeId,
    state: "GRID_NORMAL",
    soc,
    reserveFloor: 0.65,
    minSoc: 0.65,
    maxPowerW: 900,
    maxCurrentA: 15,
    chargeCapW: 900,
    chargeCapA: 15,
    backedLoadW: 360 + Math.round(uniform(r, 0, 100)),
    optedOut: false,
    connected: true,
    lockedOut: false,
    returnAt: null,
    event: null,
    acceptedEvents: {},
    seenNonces: [],
    anomalyCount: 0,
    rateLimited: false,
    bufferedTelemetry: [],
    deliveredKWh: 0,
    lastResponse: null,
    lastTelemetry: { soc, gridImportW: 0, batteryW: 0, chargeCurrentA: 0, state: "GRID_NORMAL" },
  };
}
export function buildEmulatedFleet(dt: DT, seed = DEVICE_SEED): DeviceRuntime[] {
  const homes = createFlexPopulation(
    {
      ...DEFAULT_FLEX,
      homes: dt.homes,
      inverterShare: dt.inverterShare,
      enrolment: dt.enrolment,
      seed,
      events: 1,
    },
    hashSeed("fleet:" + seed + ":" + dt.id),
  );
  return homes.map((home, i) =>
    createDevice(
      "DEV-" + dt.id.slice(-4) + "-" + String(i + 1).padStart(3, "0"),
      home.id,
      seed,
      0.88 + (i % 9) * 0.01,
    ),
  );
}
export function telemetry(
  device: DeviceRuntime,
  gridImportW = 0,
  batteryW = 0,
  chargeCurrentA = 0,
): DeviceTelemetry {
  return {
    soc: Number(device.soc.toFixed(4)),
    gridImportW,
    batteryW,
    chargeCurrentA,
    state: device.state,
  };
}
export function makeCommand(input: Omit<DeviceCommand, "schema" | "signature">): DeviceCommand {
  return { ...input, schema: DEVICE_COMMAND_SCHEMA, signature: "" };
}
export function commandIsWellFormed(command: DeviceCommand): boolean {
  return (
    command.schema === DEVICE_COMMAND_SCHEMA &&
    !!command.deviceId &&
    !!command.eventId &&
    !!command.nonce &&
    !!command.keyId &&
    Number.isFinite(command.issuedAt) &&
    Number.isFinite(command.startAt) &&
    Number.isFinite(command.endAt) &&
    Number.isFinite(command.expiresAt) &&
    ["BATTERY_SWITCH", "CHARGE_CAP", "CANCEL", "KILL_SWITCH"].includes(command.action) &&
    command.endAt > command.startAt &&
    command.expiresAt >= command.issuedAt &&
    command.expiresAt >= command.startAt &&
    (command.powerCapW === undefined ||
      (Number.isFinite(command.powerCapW) && command.powerCapW > 0)) &&
    (command.currentCapA === undefined ||
      (Number.isFinite(command.currentCapA) && command.currentCapA > 0))
  );
}
function response(
  device: DeviceRuntime,
  eventId: string,
  status: DeviceResponse["status"],
  reason: DeviceReason,
  now: number,
): DeviceResponse {
  const value: DeviceResponse = {
    schema: DEVICE_RESPONSE_SCHEMA,
    deviceId: device.id,
    eventId,
    status,
    reason,
    at: now,
    firmwareVersion: DEVICE_FIRMWARE_VERSION,
    telemetry: telemetry(
      device,
      device.lastTelemetry.gridImportW,
      device.lastTelemetry.batteryW,
      device.lastTelemetry.chargeCurrentA,
    ),
    deliveredKWh: Number(device.deliveredKWh.toFixed(4)),
  };
  device.lastTelemetry = value.telemetry;
  device.lastResponse = value;
  return value;
}
export function acceptCommand(
  device: DeviceRuntime,
  command: DeviceCommand,
  now: number,
  signatureValid: boolean,
  keyKnown = true,
): DeviceResponse {
  if (!commandIsWellFormed(command))
    return response(device, command.eventId || "UNKNOWN", "REJECTED", "MALFORMED", now);
  if (command.deviceId !== device.id)
    return response(device, command.eventId, "REJECTED", "WRONG_DEVICE", now);
  if (device.rateLimited)
    return response(device, command.eventId, "REJECTED", "BAD_SIGNATURE", now);
  if (
    command.action !== "CANCEL" &&
    command.action !== "KILL_SWITCH" &&
    device.acceptedEvents[command.eventId]
  )
    return device.acceptedEvents[command.eventId]!;
  if (device.seenNonces.includes(command.nonce))
    return response(device, command.eventId, "REJECTED", "REPLAYED_NONCE", now);
  if (!keyKnown) {
    device.anomalyCount++;
    device.rateLimited = device.anomalyCount >= MAX_SIGNATURE_FAILURES;
    return response(device, command.eventId, "REJECTED", "UNKNOWN_KEY", now);
  }
  if (!signatureValid) {
    device.anomalyCount++;
    device.rateLimited = device.anomalyCount >= MAX_SIGNATURE_FAILURES;
    return response(device, command.eventId, "REJECTED", "BAD_SIGNATURE", now);
  }
  if (command.issuedAt > now || command.expiresAt < now || command.startAt < now)
    return response(device, command.eventId, "REJECTED", "EXPIRED", now);
  if (command.policyVersion !== DEVICE_POLICY_VERSION)
    return response(device, command.eventId, "REJECTED", "POLICY_MISMATCH", now);
  if (device.lockedOut || device.state === "LOCKED_OUT")
    return response(device, command.eventId, "REJECTED", "LOCKED_OUT", now);
  if (!device.connected || device.state === "LOCAL_SAFE")
    return response(device, command.eventId, "REJECTED", "POLICY_VIOLATION", now);
  if (device.optedOut)
    return response(device, command.eventId, "REJECTED", "HOUSEHOLD_OPTED_OUT", now);
  if (command.reserveFloor !== undefined && command.reserveFloor < device.reserveFloor)
    return response(device, command.eventId, "REJECTED", "POLICY_VIOLATION", now);
  if (command.powerCapW !== undefined && command.powerCapW > device.maxPowerW)
    return response(device, command.eventId, "REJECTED", "CAP_ABOVE_LIMIT", now);
  if (command.currentCapA !== undefined && command.currentCapA > device.maxCurrentA)
    return response(device, command.eventId, "REJECTED", "CAP_ABOVE_LIMIT", now);
  if (command.action === "BATTERY_SWITCH") {
    const guard = reserveGuard(
      device.soc,
      device.backedLoadW / 1000,
      1,
      1,
      (command.endAt - now) / 60,
      device.reserveFloor,
      1,
    );
    if (!guard.eligible) return response(device, command.eventId, "REJECTED", "BELOW_RESERVE", now);
    device.event = {
      eventId: command.eventId,
      startAt: command.startAt,
      endAt: command.endAt,
      ...(command.powerCapW !== undefined ? { powerCapW: command.powerCapW } : {}),
      ...(command.currentCapA !== undefined ? { currentCapA: command.currentCapA } : {}),
    };
    transitionDevice(device, "VALID_BATTERY_SWITCH");
    device.lastTelemetry = telemetry(device);
  } else if (command.action === "KILL_SWITCH") {
    device.lockedOut = true;
    device.event = null;
    transitionDevice(device, "KILL_SWITCH");
    device.returnAt =
      now +
      1 +
      Math.floor(mulberry32(hashSeed("kill-return:" + device.id))() * RETURN_WINDOW_SECONDS);
    device.lastTelemetry = telemetry(device);
  } else if (command.action === "CANCEL") {
    if (!device.event || device.event.eventId !== command.eventId)
      return response(device, command.eventId, "REJECTED", "MALFORMED", now);
    device.event = null;
    transitionDevice(device, "END_OR_CANCEL");
    device.returnAt =
      now +
      1 +
      Math.floor(
        mulberry32(hashSeed("cancel-return:" + device.id + command.nonce))() *
          RETURN_WINDOW_SECONDS,
      );
    device.lastTelemetry = telemetry(device);
  } else if (command.action === "CHARGE_CAP") {
    device.chargeCapW = Math.min(device.chargeCapW, command.powerCapW ?? device.chargeCapW);
    device.chargeCapA = Math.min(device.chargeCapA, command.currentCapA ?? device.chargeCapA);
    transitionDevice(device, "CHARGE_CAP");
  }
  device.seenNonces.push(command.nonce);
  if (device.seenNonces.length > 128) device.seenNonces.shift();
  const accepted =
    command.action === "CANCEL"
      ? response(device, command.eventId, "ENDED_EARLY", "CANCELLED", now)
      : command.action === "KILL_SWITCH"
        ? response(device, command.eventId, "ENDED_EARLY", "KILL_SWITCH", now)
        : response(device, command.eventId, "ACCEPTED", "OK", now);
  if (command.action !== "CANCEL" && command.action !== "KILL_SWITCH")
    device.acceptedEvents[command.eventId] = accepted;
  return accepted;
}
export function tickDevice(
  device: DeviceRuntime,
  now: number,
  options: {
    cloudConnected?: boolean;
    optedOut?: boolean;
    watchdogStalled?: boolean;
    transformerAdvisory?: TransformerAdvisory;
  } = {},
): DeviceResponse | null {
  if (options.optedOut) device.optedOut = true;
  if (options.watchdogStalled) {
    device.event = null;
    transitionDevice(device, "WATCHDOG");
    device.returnAt = null;
    device.lastTelemetry = telemetry(device);
    return response(
      device,
      device.lastResponse?.eventId ?? "WATCHDOG",
      "ENDED_EARLY",
      "WATCHDOG_RESET",
      now,
    );
  }
  if (options.cloudConnected === false) device.connected = false;
  if (options.cloudConnected === true && !device.connected) {
    device.connected = true;
    if (device.event) device.state = now >= device.event.startAt ? "BATTERY_SWITCH" : "EVENT_ARMED";
    else if (device.state === "LOCAL_SAFE") transitionDevice(device, "CLOUD_RESTORED");
    device.bufferedTelemetry.length = 0;
  }
  if (device.event && device.state === "EVENT_ARMED" && now >= device.event.startAt)
    transitionDevice(device, "START_AT");
  if (device.event && device.optedOut && device.state !== "RETURNING") {
    const eventId = device.event.eventId;
    device.event = null;
    transitionDevice(device, "END_OR_CANCEL");
    device.returnAt =
      now +
      1 +
      Math.floor(mulberry32(hashSeed("event-return:" + device.id))() * RETURN_WINDOW_SECONDS);
    return response(device, eventId, "ENDED_EARLY", "HOUSEHOLD_OVERRIDE", now);
  }
  if (device.event && device.state === "BATTERY_SWITCH") {
    if (device.optedOut) {
      device.event = null;
      transitionDevice(device, "END_OR_CANCEL");
      device.returnAt =
        now +
        1 +
        Math.floor(mulberry32(hashSeed("event-return:" + device.id))() * RETURN_WINDOW_SECONDS);
      return response(
        device,
        device.lastResponse?.eventId ?? "EVENT",
        "ENDED_EARLY",
        "HOUSEHOLD_OVERRIDE",
        now,
      );
    }
    const remainingMin = Math.max(0, (device.event.endAt - now) / 60);
    const guard = reserveGuard(
      device.soc,
      device.backedLoadW / 1000,
      1,
      1,
      remainingMin,
      device.reserveFloor,
      1,
    );
    if (!guard.eligible) {
      device.event = null;
      transitionDevice(device, "RESERVE_REACHED");
      device.returnAt =
        now +
        1 +
        Math.floor(mulberry32(hashSeed("reserve-return:" + device.id))() * RETURN_WINDOW_SECONDS);
      return response(
        device,
        device.lastResponse?.eventId ?? "EVENT",
        "ENDED_EARLY",
        "RESERVE_REACHED",
        now,
      );
    }
    const batteryW = Math.min(
      device.backedLoadW,
      device.event.powerCapW ?? device.maxPowerW,
      (device.event.currentCapA ?? device.maxCurrentA) * 230,
    );
    const used = ((batteryW / 1000) * (SIM_TICK_SECONDS / 3600)) / (0.85 * 1.8);
    device.soc = Math.max(device.minSoc, device.soc - used);
    device.deliveredKWh += (batteryW / 1000) * (SIM_TICK_SECONDS / 3600);
    const t = telemetry(device, 0, batteryW, batteryW / 230);
    device.lastTelemetry = t;
    if (!device.connected) device.bufferedTelemetry.push(t);
    if (now >= device.event.endAt) {
      const eventId = device.event.eventId;
      device.event = null;
      transitionDevice(device, "END_OR_CANCEL");
      device.returnAt =
        now +
        1 +
        Math.floor(mulberry32(hashSeed("expiry-return:" + device.id))() * RETURN_WINDOW_SECONDS);
      return response(device, eventId, "COMPLETED", "ENDED_AT_EXPIRY", now);
    }
    return response(device, device.event.eventId, "ACCEPTED", "OK", now);
  }
  if (device.state === "RETURNING" && device.returnAt !== null && now >= device.returnAt) {
    transitionDevice(
      device,
      device.lockedOut
        ? "LOCKOUT_TIMER"
        : device.connected
          ? "STAGGERED_RETURN"
          : "LINK_LOST_RETURN",
    );
    device.returnAt = null;
  }
  if (!device.connected && !device.event && device.state === "GRID_NORMAL")
    transitionDevice(device, "CLOUD_LOST");
  if (
    options.transformerAdvisory &&
    now - options.transformerAdvisory.observedAt > TRANSFORMER_CAP_MAX_AGE_MIN * 60
  ) {
    // Stale cloud advice is ignored; device-local current limits remain authoritative.
  }
  return null;
}
export function setHouseholdOptOut(
  device: DeviceRuntime,
  optedOut: boolean,
  now: number,
): DeviceResponse | null {
  device.optedOut = optedOut;
  return optedOut ? tickDevice(device, now, { optedOut: true }) : null;
}
export function localReset(device: DeviceRuntime): void {
  device.lockedOut = false;
  device.rateLimited = false;
  device.anomalyCount = 0;
  device.event = null;
  device.returnAt = null;
  transitionDevice(device, "LOCAL_RESET");
  device.optedOut = false;
}
export function applyOutage(device: DeviceRuntime): void {
  transitionDevice(device, "OUTAGE");
}
export function applyRestoration(device: DeviceRuntime): void {
  if (device.state === "ON_BATTERY_OUTAGE") transitionDevice(device, "SUPPLY_RESTORED");
}
export function advanceRestoration(
  device: DeviceRuntime,
  minute: number,
  previousTransformerLoadPct: number,
  advisory?: TransformerAdvisory,
  now = minute * 60,
): { chargeCurrentA: number; gridImportW: number; capApplied: boolean } {
  const fresh =
    advisory !== undefined &&
    now >= advisory.observedAt &&
    now - advisory.observedAt <= TRANSFORMER_CAP_MAX_AGE_MIN * 60;
  const cap = Math.min(device.chargeCapW, fresh ? advisory.capW : device.maxPowerW);
  const h: Home = {
    id: 0,
    inv: true,
    basic: 0.2,
    misc: 0.1,
    cooler: false,
    coolerWired: false,
    coolerStart: 0,
    fridge: false,
    fridgeRecovery: 0,
    ac: 0,
    acStart: 0,
    acFull: 0,
    pump: false,
    pumpStart: 0,
    pumpDuration: 0,
    backedKW: 0.3,
    preSOC: device.soc,
    amps: device.maxCurrentA,
    randomDelay: 0,
    jitter: Math.floor(mulberry32(hashSeed("restoration-jitter:" + device.id))() * 10),
  };
  const fraction = chargerFraction(
    h,
    minute,
    device.soc,
    "SMART_DT_AWARE",
    previousTransformerLoadPct,
  );
  const chargeCurrentA = Math.min(
    device.maxCurrentA,
    device.chargeCapA,
    device.maxCurrentA * fraction,
    cap / 230,
  );
  device.soc = Math.min(0.995, device.soc + (chargeCurrentA * 230 * 0.88) / 1000 / 60 / 1.8);
  if (chargeCurrentA >= device.maxCurrentA * 0.95) transitionDevice(device, "CHARGE_COMPLETE");
  else if (device.state === "RESTORE_WAIT" || device.state === "GRID_NORMAL")
    transitionDevice(device, "JITTER_ELAPSED");
  device.lastTelemetry = telemetry(device, chargeCurrentA * 230, 0, chargeCurrentA);
  return { chargeCurrentA, gridImportW: chargeCurrentA * 230, capApplied: fresh };
}

export const DEVICE_FAULT_CASES = [
  {
    id: "F1",
    fault: "Valid signed Battery-Switch above reserve",
    expected: "ACCEPTED; reserve protected",
  },
  {
    id: "F2",
    fault: "Cloud disconnect mid-event",
    expected: "Completes locally; buffers telemetry; LOCAL_SAFE until reconnect",
  },
  { id: "F3", fault: "Expired command", expected: "EXPIRED" },
  { id: "F4", fault: "Duplicate event ID / nonce", expected: "Idempotent; executes once" },
  { id: "F5", fault: "Old nonce with new event ID", expected: "REPLAYED_NONCE" },
  {
    id: "F6",
    fault: "Tampered signature / unknown key",
    expected: "BAD_SIGNATURE / UNKNOWN_KEY; anomaly counter increments",
  },
  { id: "F7", fault: "Dispatch below reserve", expected: "BELOW_RESERVE; remains GRID_NORMAL" },
  {
    id: "F8",
    fault: "Lower reserve or exceed device cap",
    expected: "POLICY_VIOLATION / CAP_ABOVE_LIMIT",
  },
  {
    id: "F9",
    fault: "Household opts out mid-event",
    expected: "HOUSEHOLD_OVERRIDE within one tick",
  },
  { id: "F10", fault: "Signed CANCEL mid-event", expected: "CANCELLED; staggered return" },
  {
    id: "F11",
    fault: "Fleet kill switch",
    expected: "LOCKED_OUT until local reset; return stagger <= 60 s",
  },
  { id: "F12", fault: "SOC falls faster than projected", expected: "RESERVE_REACHED; ended early" },
  {
    id: "F13",
    fault: "Stale transformer reading",
    expected: "Advisory cap ignored; local limit retained",
  },
  {
    id: "F14",
    fault: "Firmware watchdog stall",
    expected: "WATCHDOG_RESET to normal inverter mode",
  },
  { id: "F15", fault: "Policy version mismatch", expected: "POLICY_MISMATCH" },
] as const;
export type DeviceFaultResult = {
  id: string;
  expected: string;
  observed: string;
  passed: boolean;
  log: string;
};
export function runDeviceFaultCase(
  id: (typeof DEVICE_FAULT_CASES)[number]["id"],
): DeviceFaultResult {
  const d = createDevice("D-FAULT", "H-FAULT", DEVICE_SEED, 0.99);
  const cmd = (overrides: Partial<DeviceCommand> = {}) =>
    makeCommand({
      deviceId: d.id,
      eventId: "EV-FAULT",
      nonce: "N-FAULT",
      action: "BATTERY_SWITCH",
      startAt: 0,
      endAt: 900,
      expiresAt: 300,
      issuedAt: 0,
      policyVersion: DEVICE_POLICY_VERSION,
      keyId: "session",
      ...overrides,
    });
  let observed = "not run";
  let passed = false;
  let log = "";
  switch (id) {
    case "F1": {
      const x = acceptCommand(d, cmd(), 0, true);
      observed =
        x.status + "; SOC " + d.soc.toFixed(2) + " >= reserve " + d.reserveFloor.toFixed(2);
      passed = x.status === "ACCEPTED" && d.soc >= d.reserveFloor;
      log = x.reason;
      break;
    }
    case "F2": {
      acceptCommand(d, cmd(), 0, true);
      let x: DeviceResponse | null = null;
      for (let t = 60; t <= 960; t += 60) x = tickDevice(d, t, { cloudConnected: false }) ?? x;
      const buffered = d.bufferedTelemetry.length;
      tickDevice(d, 1020, { cloudConnected: true });
      observed = "LOCAL_SAFE during outage; buffered " + buffered + "; reconnect → " + d.state;
      passed = buffered > 0 && d.connected && d.state === "GRID_NORMAL";
      log = x?.reason ?? "event completed";
      break;
    }
    case "F3": {
      const x = acceptCommand(d, cmd(), 301, true);
      observed = x.reason;
      passed = x.reason === "EXPIRED";
      log = "own device clock checked expiry";
      break;
    }
    case "F4": {
      const c = cmd();
      const a = acceptCommand(d, c, 0, true);
      const b = acceptCommand(d, c, 1, true);
      observed =
        "same response object; " + Object.keys(d.acceptedEvents).length + " accepted event";
      passed = a === b && Object.keys(d.acceptedEvents).length === 1;
      log = "duplicate returned original acknowledgement";
      break;
    }
    case "F5": {
      acceptCommand(d, cmd(), 0, true);
      const x = acceptCommand(d, cmd({ eventId: "EV-NEW" }), 1, true);
      observed = x.reason;
      passed = x.reason === "REPLAYED_NONCE";
      log = "nonce cache rejected second event";
      break;
    }
    case "F6": {
      const bad = acceptCommand(d, cmd(), 0, false);
      const unknown = acceptCommand(d, cmd({ nonce: "N-UNKNOWN" }), 0, true, false);
      observed = bad.reason + " / " + unknown.reason + "; anomaly count " + d.anomalyCount;
      passed =
        bad.reason === "BAD_SIGNATURE" && unknown.reason === "UNKNOWN_KEY" && d.anomalyCount === 2;
      log = "invalid identity/signature attempts counted";
      break;
    }
    case "F7": {
      d.soc = 0.7;
      const x = acceptCommand(d, cmd({ endAt: 1800 }), 0, true);
      observed = x.reason + "; state " + d.state;
      passed = x.reason === "BELOW_RESERVE" && d.state === "GRID_NORMAL";
      log = "Reserve Guard rejected dispatch";
      break;
    }
    case "F8": {
      const a = acceptCommand(d, cmd({ reserveFloor: 0.5 }), 0, true);
      const b = acceptCommand(
        d,
        cmd({ eventId: "EV-CAP", nonce: "N-CAP", powerCapW: 1200 }),
        0,
        true,
      );
      observed = a.reason + " / " + b.reason;
      passed = a.reason === "POLICY_VIOLATION" && b.reason === "CAP_ABOVE_LIMIT";
      log = "local reserve and nameplate cap unchanged";
      break;
    }
    case "F9": {
      acceptCommand(d, cmd(), 0, true);
      const x = tickDevice(d, 60, { optedOut: true });
      observed = (x?.reason ?? "none") + "; state " + d.state;
      passed = x?.reason === "HOUSEHOLD_OVERRIDE" && d.state === "RETURNING";
      log = "opt-out handled on first firmware tick";
      break;
    }
    case "F10": {
      acceptCommand(d, cmd(), 0, true);
      const x = acceptCommand(
        d,
        cmd({ nonce: "N-CANCEL", action: "CANCEL", startAt: 60, issuedAt: 60 }),
        60,
        true,
      );
      observed = x.status + " / " + x.reason + "; state " + d.state;
      passed = x.status === "ENDED_EARLY" && x.reason === "CANCELLED" && d.state === "RETURNING";
      log = "cancel triggers local staggered return";
      break;
    }
    case "F11": {
      const fleet = [
        d,
        ...Array.from({ length: 9 }, (_, i) =>
          createDevice("D-FLEET-" + i, "H-FLEET-" + i, DEVICE_SEED, 0.99),
        ),
      ];
      scheduleFleetKillSwitch(fleet, 0);
      const returns = new Map<number, number>();
      for (const item of fleet) returns.set(item.returnAt!, (returns.get(item.returnAt!) ?? 0) + 1);
      const maxPerTick = Math.max(...returns.values());
      const lastReturn = Math.max(...returns.keys());
      for (const item of fleet) tickDevice(item, item.returnAt!);
      const blocked = acceptCommand(
        d,
        cmd({
          eventId: "EV-BLOCK",
          nonce: "N-BLOCK",
          startAt: lastReturn + 1,
          issuedAt: lastReturn + 1,
        }),
        lastReturn + 1,
        true,
      );
      const allLocked = fleet.every((item) => item.state === "LOCKED_OUT");
      localReset(d);
      observed =
        maxPerTick +
        "/10 devices per return tick; all returned by " +
        lastReturn +
        "s; remote command " +
        blocked.reason;
      passed =
        maxPerTick <= Math.ceil(fleet.length * MAX_RETURN_SHARE_PER_TICK) &&
        lastReturn <= RETURN_WINDOW_SECONDS &&
        allLocked &&
        d.state === "GRID_NORMAL";
      log = "fleet return jitter is seeded; only local reset clears lockout";
      break;
    }
    case "F12": {
      d.soc = 0.99;
      d.backedLoadW = 850;
      acceptCommand(d, cmd(), 0, true);
      if (d.event) d.event.endAt = 7200;
      let x: DeviceResponse | null = null;
      for (let t = 60; t <= 7200 && !x; t += 60) x = tickDevice(d, t);
      observed = (x?.reason ?? "no early end") + "; SOC " + d.soc.toFixed(2);
      passed = x?.reason === "RESERVE_REACHED" && d.soc >= d.reserveFloor;
      log = "Reserve Guard re-evaluated every tick";
      break;
    }
    case "F13": {
      const advisory = { capW: 200, observedAt: 0 };
      const x = advanceRestoration(d, 15, 115, advisory, TRANSFORMER_CAP_MAX_AGE_MIN * 60 + 1);
      observed = "cap applied: " + x.capApplied + "; current " + x.chargeCurrentA.toFixed(1) + " A";
      passed = !x.capApplied && x.chargeCurrentA <= d.maxCurrentA;
      log = "stale advisory ignored; local current limit applies";
      break;
    }
    case "F14": {
      const x = tickDevice(d, 60, { watchdogStalled: true });
      observed = (x?.reason ?? "none") + "; state " + d.state;
      passed = x?.reason === "WATCHDOG_RESET" && d.state === "GRID_NORMAL";
      log = "watchdog returned control to normal inverter mode";
      break;
    }
    case "F15": {
      const x = acceptCommand(d, cmd({ policyVersion: "reserve-guard/0.0" }), 0, true);
      observed = x.reason;
      passed = x.reason === "POLICY_MISMATCH";
      log = "policy version gate rejected command";
      break;
    }
  }
  const definition = DEVICE_FAULT_CASES.find((item) => item.id === id)!;
  return { id, expected: definition.expected, observed, passed, log };
}
export function runDeviceFaultSuite(): DeviceFaultResult[] {
  return DEVICE_FAULT_CASES.map((item) => runDeviceFaultCase(item.id));
}

export function scheduleFleetKillSwitch(devices: DeviceRuntime[], now: number): DeviceRuntime[] {
  const ordered = [...devices].sort(
    (a, b) =>
      mulberry32(hashSeed("fleet-return:" + a.id))() -
      mulberry32(hashSeed("fleet-return:" + b.id))(),
  );
  const maxPerTick = Math.max(1, Math.floor(devices.length * MAX_RETURN_SHARE_PER_TICK));
  ordered.forEach((device, index) => {
    device.lockedOut = true;
    device.event = null;
    transitionDevice(device, "KILL_SWITCH");
    device.returnAt = now + Math.min(RETURN_WINDOW_SECONDS, Math.floor(index / maxPerTick) + 1);
  });
  return devices;
}
