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
export const RETURN_WINDOW_SECONDS = 60;
export const SIM_TICK_SECONDS = 60;

export type DeviceAction = "BATTERY_SWITCH" | "CHARGE_CAP" | "CANCEL" | "KILL_SWITCH";
export type DeviceState =
  | "GRID_NORMAL" | "ON_BATTERY_OUTAGE" | "RESTORE_WAIT" | "CHARGE_LIMITED"
  | "CHARGE_NORMAL" | "EVENT_ARMED" | "BATTERY_SWITCH" | "RETURNING"
  | "LOCAL_SAFE" | "LOCKED_OUT";
export type DeviceReason =
  | "OK" | "MALFORMED" | "WRONG_DEVICE" | "BAD_SIGNATURE" | "UNKNOWN_KEY"
  | "EXPIRED" | "REPLAYED_NONCE" | "DUPLICATE_EVENT" | "POLICY_MISMATCH"
  | "POLICY_VIOLATION" | "CAP_ABOVE_LIMIT" | "BELOW_RESERVE" | "HOUSEHOLD_OPTED_OUT"
  | "LOCKED_OUT" | "ENDED_AT_EXPIRY" | "RESERVE_REACHED" | "HOUSEHOLD_OVERRIDE"
  | "CANCELLED" | "KILL_SWITCH" | "WATCHDOG_RESET";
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
  backedLoadW: number;
  optedOut: boolean;
  connected: boolean;
  lockedOut: boolean;
  returnAt: number | null;
  event: { eventId: string; startAt: number; endAt: number; powerCapW?: number; currentCapA?: number } | null;
  acceptedEvents: Record<string, DeviceResponse>;
  seenNonces: string[];
  anomalyCount: number;
  bufferedTelemetry: DeviceTelemetry[];
  deliveredKWh: number;
  lastResponse: DeviceResponse | null;
};
export type TransformerAdvisory = { capW: number; observedAt: number };
export const DEVICE_TRANSITIONS: ReadonlyArray<{ from: DeviceState; event: string; to: DeviceState }> = [
  { from: "GRID_NORMAL", event: "OUTAGE", to: "ON_BATTERY_OUTAGE" },
  { from: "ON_BATTERY_OUTAGE", event: "SUPPLY_RESTORED", to: "RESTORE_WAIT" },
  { from: "RESTORE_WAIT", event: "JITTER_ELAPSED", to: "CHARGE_LIMITED" },
  { from: "CHARGE_LIMITED", event: "RAMP_COMPLETE", to: "CHARGE_NORMAL" },
  { from: "GRID_NORMAL", event: "VALID_BATTERY_SWITCH", to: "EVENT_ARMED" },
  { from: "EVENT_ARMED", event: "START_AT", to: "BATTERY_SWITCH" },
  { from: "BATTERY_SWITCH", event: "END_OR_CANCEL", to: "RETURNING" },
  { from: "BATTERY_SWITCH", event: "RESERVE_REACHED", to: "RETURNING" },
  { from: "RETURNING", event: "JITTER_ELAPSED", to: "GRID_NORMAL" },
  { from: "GRID_NORMAL", event: "CLOUD_LOST", to: "LOCAL_SAFE" },
  { from: "LOCAL_SAFE", event: "CLOUD_RESTORED", to: "GRID_NORMAL" },
  { from: "BATTERY_SWITCH", event: "KILL_SWITCH", to: "LOCKED_OUT" },
  { from: "LOCKED_OUT", event: "LOCAL_RESET", to: "GRID_NORMAL" },
  { from: "BATTERY_SWITCH", event: "WATCHDOG", to: "GRID_NORMAL" },
];
export function createDevice(id: string, homeId: string, seed = DEVICE_SEED, soc = 0.92): DeviceRuntime {
  const r = mulberry32(hashSeed("device:" + seed + ":" + id));
  return {
    id, homeId, state: "GRID_NORMAL", soc, reserveFloor: 0.65, minSoc: 0.65,
    maxPowerW: 900, maxCurrentA: 15, backedLoadW: 360 + Math.round(uniform(r, 0, 100)),
    optedOut: false, connected: true, lockedOut: false, returnAt: null, event: null,
    acceptedEvents: {}, seenNonces: [], anomalyCount: 0, bufferedTelemetry: [],
    deliveredKWh: 0, lastResponse: null,
  };
}
export function buildEmulatedFleet(dt: DT, seed = DEVICE_SEED): DeviceRuntime[] {
  const homes = createFlexPopulation({
    ...DEFAULT_FLEX, homes: dt.homes, inverterShare: dt.inverterShare,
    enrolment: dt.enrolment, seed, events: 1,
  }, hashSeed("fleet:" + seed + ":" + dt.id));
  return homes.map((home, i) => createDevice("DEV-" + dt.id.slice(-4) + "-" + String(i + 1).padStart(3, "0"), home.id, seed, 0.88 + (i % 9) * 0.01));
}
export function telemetry(device: DeviceRuntime, gridImportW = 0, batteryW = 0, chargeCurrentA = 0): DeviceTelemetry {
  return { soc: Number(device.soc.toFixed(4)), gridImportW, batteryW, chargeCurrentA, state: device.state };
}
export function makeCommand(input: Omit<DeviceCommand, "schema" | "signature">): DeviceCommand {
  return { ...input, schema: DEVICE_COMMAND_SCHEMA, signature: "" };
}
export function commandIsWellFormed(command: DeviceCommand): boolean {
  return command.schema === DEVICE_COMMAND_SCHEMA &&
    !!command.deviceId && !!command.eventId && !!command.nonce && !!command.keyId &&
    Number.isFinite(command.issuedAt) && Number.isFinite(command.startAt) &&
    Number.isFinite(command.endAt) && Number.isFinite(command.expiresAt) &&
    command.endAt > command.startAt && command.expiresAt >= command.issuedAt &&
    (command.powerCapW === undefined || (Number.isFinite(command.powerCapW) && command.powerCapW > 0)) &&
    (command.currentCapA === undefined || (Number.isFinite(command.currentCapA) && command.currentCapA > 0));
}
function response(device: DeviceRuntime, eventId: string, status: DeviceResponse["status"], reason: DeviceReason, now: number): DeviceResponse {
  const value: DeviceResponse = {
    schema: DEVICE_RESPONSE_SCHEMA, deviceId: device.id, eventId, status, reason,
    at: now, firmwareVersion: DEVICE_FIRMWARE_VERSION, telemetry: telemetry(device),
    deliveredKWh: Number(device.deliveredKWh.toFixed(4)),
  };
  device.lastResponse = value;
  return value;
}
export function acceptCommand(device: DeviceRuntime, command: DeviceCommand, now: number, signatureValid: boolean, keyKnown = true): DeviceResponse {
  if (!commandIsWellFormed(command)) return response(device, command.eventId || "UNKNOWN", "REJECTED", "MALFORMED", now);
  if (command.deviceId !== device.id) return response(device, command.eventId, "REJECTED", "WRONG_DEVICE", now);
  if (device.acceptedEvents[command.eventId]) return device.acceptedEvents[command.eventId]!;
  if (device.seenNonces.includes(command.nonce)) return response(device, command.eventId, "REJECTED", "REPLAYED_NONCE", now);
  if (!keyKnown) { device.anomalyCount++; return response(device, command.eventId, "REJECTED", "UNKNOWN_KEY", now); }
  if (!signatureValid) { device.anomalyCount++; return response(device, command.eventId, "REJECTED", "BAD_SIGNATURE", now); }
  if (command.issuedAt > now || command.expiresAt < now || command.startAt < now) return response(device, command.eventId, "REJECTED", "EXPIRED", now);
  if (command.policyVersion !== DEVICE_POLICY_VERSION) return response(device, command.eventId, "REJECTED", "POLICY_MISMATCH", now);
  if (device.lockedOut || device.state === "LOCKED_OUT") return response(device, command.eventId, "REJECTED", "LOCKED_OUT", now);
  if (device.optedOut) return response(device, command.eventId, "REJECTED", "HOUSEHOLD_OPTED_OUT", now);
  if (command.reserveFloor !== undefined && command.reserveFloor < device.reserveFloor) return response(device, command.eventId, "REJECTED", "POLICY_VIOLATION", now);
  if (command.powerCapW !== undefined && command.powerCapW > device.maxPowerW) return response(device, command.eventId, "REJECTED", "CAP_ABOVE_LIMIT", now);
  if (command.currentCapA !== undefined && command.currentCapA > device.maxCurrentA) return response(device, command.eventId, "REJECTED", "CAP_ABOVE_LIMIT", now);
  if (command.action === "BATTERY_SWITCH") {
    const guard = reserveGuard(device.soc, device.backedLoadW / 1000, 1, 1, (command.endAt - now) / 60, device.reserveFloor, 1);
    if (!guard.eligible) return response(device, command.eventId, "REJECTED", "BELOW_RESERVE", now);
    device.event = { eventId: command.eventId, startAt: command.startAt, endAt: command.endAt, powerCapW: command.powerCapW, currentCapA: command.currentCapA };
    device.state = "EVENT_ARMED";
  } else if (command.action === "KILL_SWITCH") {
    device.lockedOut = true; device.state = "LOCKED_OUT"; device.event = null;
    device.returnAt = now + 1 + Math.floor((hashSeed(device.id) % 59000) / 1000);
  } else if (command.action === "CANCEL") {
    device.event = null; device.state = "RETURNING";
    device.returnAt = now + 1 + Math.floor(hashSeed(device.id + command.nonce) % 59000);
  } else if (command.action === "CHARGE_CAP") {
    device.state = "CHARGE_LIMITED";
  }
  device.seenNonces.push(command.nonce);
  if (device.seenNonces.length > 128) device.seenNonces.shift();
  const accepted = response(device, command.eventId, "ACCEPTED", "OK", now);
  device.acceptedEvents[command.eventId] = accepted;
  return accepted;
}
export function tickDevice(device: DeviceRuntime, now: number, options: { cloudConnected?: boolean; optedOut?: boolean; watchdogStalled?: boolean; transformerAdvisory?: TransformerAdvisory } = {}): DeviceResponse | null {
  if (options.optedOut) device.optedOut = true;
  if (options.watchdogStalled) {
    device.event = null; device.state = "GRID_NORMAL"; device.returnAt = null;
    return response(device, device.lastResponse?.eventId ?? "WATCHDOG", "ENDED_EARLY", "WATCHDOG_RESET", now);
  }
  if (options.cloudConnected === false) device.connected = false;
  if (options.cloudConnected === true && !device.connected) {
    device.connected = true; device.state = device.lockedOut ? "LOCKED_OUT" : "GRID_NORMAL";
    device.bufferedTelemetry.length = 0;
  }
  if (device.event && device.state === "EVENT_ARMED" && now >= device.event.startAt) device.state = "BATTERY_SWITCH";
  if (device.event && device.state === "BATTERY_SWITCH") {
    if (device.optedOut) {
      device.event = null; device.state = "RETURNING"; device.returnAt = now + 1 + (hashSeed(device.id) % 59000) / 1000;
      return response(device, device.lastResponse?.eventId ?? "EVENT", "ENDED_EARLY", "HOUSEHOLD_OVERRIDE", now);
    }
    const remainingMin = Math.max(0, (device.event.endAt - now) / 60);
    const guard = reserveGuard(device.soc, device.backedLoadW / 1000, 1, 1, remainingMin, device.reserveFloor, 1);
    if (!guard.eligible) {
      device.event = null; device.state = "RETURNING"; device.returnAt = now + 1 + (hashSeed(device.id) % 59000) / 1000;
      return response(device, device.lastResponse?.eventId ?? "EVENT", "ENDED_EARLY", "RESERVE_REACHED", now);
    }
    const used = (device.backedLoadW / 1000) * (SIM_TICK_SECONDS / 3600) / (0.85 * 1.8);
    device.soc = Math.max(device.minSoc, device.soc - used);
    device.deliveredKWh += device.backedLoadW / 1000 * (SIM_TICK_SECONDS / 3600);
    const t = telemetry(device, 0, device.backedLoadW, 0);
    if (!device.connected) device.bufferedTelemetry.push(t);
    if (now >= device.event.endAt) {
      const eventId = device.event.eventId;
      device.event = null; device.state = "RETURNING";
      device.returnAt = now + 1 + (hashSeed(device.id) % 59000) / 1000;
      return response(device, eventId, "COMPLETED", "ENDED_AT_EXPIRY", now);
    }
    return response(device, device.event.eventId, "ACCEPTED", "OK", now);
  }
  if (device.state === "RETURNING" && device.returnAt !== null && now >= device.returnAt) {
    device.state = device.lockedOut ? "LOCKED_OUT" : device.connected ? "GRID_NORMAL" : "LOCAL_SAFE";
    device.returnAt = null;
  }
  if (!device.connected && !device.event && device.state !== "LOCKED_OUT") device.state = "LOCAL_SAFE";
  if (options.transformerAdvisory && now - options.transformerAdvisory.observedAt > TRANSFORMER_CAP_MAX_AGE_MIN * 60) {
    // Stale cloud advice is ignored; device-local current limits remain authoritative.
  }
  return null;
}
export function setHouseholdOptOut(device: DeviceRuntime, optedOut: boolean, now: number): DeviceResponse | null {
  device.optedOut = optedOut;
  return optedOut ? tickDevice(device, now, { optedOut: true }) : null;
}
export function localReset(device: DeviceRuntime): void {
  device.lockedOut = false; device.event = null; device.returnAt = null; device.state = "GRID_NORMAL";
  device.optedOut = false;
}
export function applyOutage(device: DeviceRuntime): void { device.state = "ON_BATTERY_OUTAGE"; }
export function applyRestoration(device: DeviceRuntime): void { if (device.state === "ON_BATTERY_OUTAGE") device.state = "RESTORE_WAIT"; }
export function advanceRestoration(device: DeviceRuntime, minute: number, previousTransformerLoadPct: number, advisory?: TransformerAdvisory, now = minute * 60): { chargeCurrentA: number; gridImportW: number; capApplied: boolean } {
  const fresh = advisory !== undefined && now - advisory.observedAt <= TRANSFORMER_CAP_MAX_AGE_MIN * 60;
  const cap = fresh ? advisory.capW : device.maxPowerW;
  const h: Home = { id: 0, inv: true, basic: 0.2, misc: 0.1, cooler: false, coolerWired: false, coolerStart: 0, fridge: false, fridgeRecovery: 0, ac: 0, acStart: 0, acFull: 0, pump: false, pumpStart: 0, pumpDuration: 0, backedKW: 0.3, preSOC: device.soc, amps: device.maxCurrentA, randomDelay: 0, jitter: hashSeed(device.id) % 10 };
  const fraction = chargerFraction(h, minute, device.soc, "SMART_DT_AWARE", previousTransformerLoadPct);
  const chargeCurrentA = Math.min(device.maxCurrentA, device.maxCurrentA * fraction, (cap / 230));
  device.soc = Math.min(0.995, device.soc + (chargeCurrentA * 230 * 0.88 / 1000) / 60 / 1.8);
  device.state = chargeCurrentA >= device.maxCurrentA * 0.95 ? "CHARGE_NORMAL" : "CHARGE_LIMITED";
  return { chargeCurrentA, gridImportW: chargeCurrentA * 230, capApplied: fresh };
}
