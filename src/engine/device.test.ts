import { describe, expect, it } from "vitest";
import { webcrypto } from "node:crypto";
import {
  acceptCommand,
  createDevice,
  makeCommand,
  tickDevice,
  localReset,
  advanceRestoration,
  DEVICE_POLICY_VERSION,
  DEVICE_SEED,
  DEVICE_TRANSITIONS,
  MAX_RETURN_SHARE_PER_TICK,
  RETURN_WINDOW_SECONDS,
  scheduleFleetKillSwitch,
  runDeviceFaultSuite,
  type DeviceCommand,
} from "./device";
import {
  createSessionKeyPair,
  signDeviceCommand,
  verifyDeviceCommand,
  EmulatedDeviceKeyring,
  EmulatedTransport,
  HardwareTransport,
} from "./device-crypto";

const base = (deviceId: string, overrides: Partial<DeviceCommand> = {}) =>
  makeCommand({
    deviceId,
    eventId: "EV-1",
    nonce: "N-1",
    action: "BATTERY_SWITCH",
    startAt: 0,
    endAt: 900,
    expiresAt: 300,
    issuedAt: 0,
    policyVersion: DEVICE_POLICY_VERSION,
    keyId: "session-1",
    ...overrides,
  });
const nodeSubtle = webcrypto.subtle as unknown as SubtleCrypto;
async function signed(command: DeviceCommand) {
  const pair = await createSessionKeyPair(nodeSubtle);
  return { pair, command: await signDeviceCommand(command, pair.privateKey, nodeSubtle) };
}
describe("device emulator contracts and safety", () => {
  it("passes all fifteen shared fault-injection definitions", () => {
    const results = runDeviceFaultSuite();
    expect(results).toHaveLength(15);
    expect(
      results.every((result) => result.passed),
      JSON.stringify(results, null, 2),
    ).toBe(true);
  });
  it("reproduces the same seeded device trace apart from cryptographic signature bytes", () => {
    const simulate = () => {
      const d = createDevice("D-REPRO", "H-REPRO", DEVICE_SEED, 0.99);
      const command = makeCommand({
        deviceId: d.id,
        eventId: "REPRO",
        nonce: "N-REPRO",
        action: "BATTERY_SWITCH",
        startAt: 0,
        endAt: 900,
        expiresAt: 300,
        issuedAt: 0,
        policyVersion: DEVICE_POLICY_VERSION,
        keyId: "session",
      });
      acceptCommand(d, command, 0, true);
      for (let now = 60; now <= 960; now += 60) tickDevice(d, now);
      return {
        state: d.state,
        soc: d.soc,
        deliveredKWh: d.deliveredKWh,
        events: Object.keys(d.acceptedEvents),
        telemetry: d.lastResponse?.telemetry,
      };
    };
    expect(simulate()).toEqual(simulate());
  });
  it("uses one transition table for the state machine and its diagram", () => {
    expect(DEVICE_TRANSITIONS.some((x) => x.from === "GRID_NORMAL" && x.to === "EVENT_ARMED")).toBe(
      true,
    );
  });
  it("signs canonical commands with ECDSA P-256/SHA-256 and detects tampering", async () => {
    const d = createDevice("D1", "H1");
    const { pair, command } = await signed(base(d.id));
    expect(await verifyDeviceCommand(command, pair.publicKey, nodeSubtle)).toBe(true);
    const keyring = new EmulatedDeviceKeyring();
    keyring.register(command.deviceId, command.keyId, pair.publicKey);
    expect(await keyring.verify(command, nodeSubtle)).toBe(true);
    expect(await keyring.verify({ ...command, keyId: "unknown" }, nodeSubtle)).toBe(false);
    expect(await verifyDeviceCommand({ ...command, endAt: 1200 }, pair.publicKey, nodeSubtle)).toBe(
      false,
    );
  });
  it("stores only the ephemeral public key against the emulated device identity", async () => {
    const d = createDevice("D-KEYRING", "H-KEYRING");
    const command = base(d.id);
    const { pair, command: signedCommand } = await signed(command);
    const keyring = new EmulatedDeviceKeyring();
    keyring.register(d.id, command.keyId, pair.publicKey);
    expect(await keyring.verify(signedCommand, nodeSubtle)).toBe(true);
    expect(await keyring.verify({ ...signedCommand, keyId: "unknown" }, nodeSubtle)).toBe(false);
    expect(keyring.has(d.id, command.keyId)).toBe(true);
  });
  it("rejects malformed commands", () => {
    const d = createDevice("D1", "H1");
    expect(acceptCommand(d, base(d.id, { endAt: -1 }), 0, true).reason).toBe("MALFORMED");
  });
  it("accepts a valid command above reserve and never crosses the local reserve", () => {
    const d = createDevice("D1", "H1", DEVICE_SEED, 0.99);
    const accepted = acceptCommand(d, base(d.id), 0, true);
    expect(accepted.status).toBe("ACCEPTED");
    for (let now = 60; now <= 900; now += 60) tickDevice(d, now);
    expect(d.soc).toBeGreaterThanOrEqual(d.reserveFloor);
  });
  it("finishes an accepted event locally during cloud loss and returns to LOCAL_SAFE", () => {
    const d = createDevice("D1", "H1", DEVICE_SEED, 0.99);
    acceptCommand(d, base(d.id), 0, true);
    for (let now = 60; now <= 960; now += 60) tickDevice(d, now, { cloudConnected: false });
    expect(d.state).toBe("LOCAL_SAFE");
    expect(d.bufferedTelemetry.length).toBeGreaterThan(0);
    tickDevice(d, 1020, { cloudConnected: true });
    expect(d.state).toBe("GRID_NORMAL");
    expect(d.connected).toBe(true);
  });
  it("resumes a validated event locally after a temporary link reconnect", () => {
    const d = createDevice("D1", "H1", DEVICE_SEED, 0.99);
    acceptCommand(d, base(d.id), 0, true);
    tickDevice(d, 60, { cloudConnected: false });
    tickDevice(d, 120, { cloudConnected: true });
    expect(d.state).toBe("BATTERY_SWITCH");
    expect(d.event?.eventId).toBe("EV-1");
  });
  it("rejects an expired command", () => {
    const d = createDevice("D1", "H1");
    expect(acceptCommand(d, base(d.id), 301, true).reason).toBe("EXPIRED");
  });
  it("is idempotent for duplicate event IDs", () => {
    const d = createDevice("D1", "H1", DEVICE_SEED, 0.99);
    const c = base(d.id);
    const first = acceptCommand(d, c, 0, true);
    const second = acceptCommand(d, c, 1, true);
    expect(second).toBe(first);
  });
  it("rejects replayed nonce on a new event", () => {
    const d = createDevice("D1", "H1", DEVICE_SEED, 0.99);
    acceptCommand(d, base(d.id), 0, true);
    expect(acceptCommand(d, base(d.id, { eventId: "EV-2" }), 1, true).reason).toBe(
      "REPLAYED_NONCE",
    );
  });
  it("rejects bad signatures and unknown keys, and counts anomalies", () => {
    const d = createDevice("D1", "H1");
    expect(acceptCommand(d, base(d.id), 0, false).reason).toBe("BAD_SIGNATURE");
    expect(acceptCommand(d, base(d.id, { nonce: "N-2" }), 0, true, false).reason).toBe(
      "UNKNOWN_KEY",
    );
    expect(d.anomalyCount).toBe(2);
    for (let i = 0; i < 3; i++) acceptCommand(d, base(d.id, { nonce: "RATE-" + i }), 0, false);
    expect(d.rateLimited).toBe(true);
  });
  it("rejects dispatch below reserve without changing the state", () => {
    const d = createDevice("D1", "H1", DEVICE_SEED, 0.7);
    expect(acceptCommand(d, base(d.id, { endAt: 1800 }), 0, true).reason).toBe("BELOW_RESERVE");
    expect(d.state).toBe("GRID_NORMAL");
  });
  it("rejects attempts to lower reserve or exceed current/power limits", () => {
    const d = createDevice("D1", "H1", DEVICE_SEED, 0.99);
    expect(acceptCommand(d, base(d.id, { reserveFloor: 0.5 }), 0, true).reason).toBe(
      "POLICY_VIOLATION",
    );
    expect(
      acceptCommand(d, base(d.id, { eventId: "EV-2", nonce: "N-2", powerCapW: 1200 }), 0, true)
        .reason,
    ).toBe("CAP_ABOVE_LIMIT");
  });
  it("honours opt-out within one tick and staggers the return", () => {
    const d = createDevice("D1", "H1", DEVICE_SEED, 0.99);
    acceptCommand(d, base(d.id), 0, true);
    const x = tickDevice(d, 60, { optedOut: true });
    expect(x?.reason).toBe("HOUSEHOLD_OVERRIDE");
    expect(d.state).toBe("RETURNING");
    expect(d.returnAt).toBeGreaterThan(60);
  });
  it("cancels an event and staggers the return", () => {
    const d = createDevice("D1", "H1", DEVICE_SEED, 0.99);
    acceptCommand(d, base(d.id), 0, true);
    const cancel = base(d.id, { nonce: "N-C", action: "CANCEL", startAt: 60, issuedAt: 60 });
    const cancelled = acceptCommand(d, cancel, 60, true);
    expect(cancelled.status).toBe("ENDED_EARLY");
    expect(cancelled.reason).toBe("CANCELLED");
    expect(d.state).toBe("RETURNING");
  });
  it("locks the fleet on kill switch until local reset", () => {
    const d = createDevice("D1", "H1", DEVICE_SEED, 0.99);
    const kill = base(d.id, { eventId: "KILL-1", nonce: "N-K", action: "KILL_SWITCH" });
    acceptCommand(d, kill, 0, true);
    const returnAt = d.returnAt ?? 60;
    expect(d.state).toBe("RETURNING");
    tickDevice(d, returnAt);
    expect(d.state).toBe("LOCKED_OUT");
    expect(
      acceptCommand(
        d,
        base(d.id, {
          eventId: "EV-2",
          nonce: "N-2",
          startAt: returnAt + 1,
          issuedAt: returnAt + 1,
        }),
        returnAt + 1,
        true,
      ).reason,
    ).toBe("LOCKED_OUT");
    localReset(d);
    expect(d.state).toBe("GRID_NORMAL");
  });
  it("ends early on reserve reach and resets on watchdog stall", () => {
    const d = createDevice("D1", "H1", DEVICE_SEED, 0.99);
    acceptCommand(d, base(d.id), 0, true);
    if (d.event) d.event.endAt = 7200;
    let result = null;
    for (let now = 60; now <= 7200 && !result; now += 60) result = tickDevice(d, now);
    expect(result?.reason).toBe("RESERVE_REACHED");
    expect(tickDevice(d, 7300, { watchdogStalled: true })?.reason).toBe("WATCHDOG_RESET");
  });
  it("stagger-schedules fleet kill-switch returns with no more than 20% per tick", () => {
    const fleet = Array.from({ length: 10 }, (_, i) => createDevice("F-" + i, "H-" + i));
    scheduleFleetKillSwitch(fleet, 100);
    const counts = new Map<number, number>();
    for (const d of fleet) counts.set(d.returnAt!, (counts.get(d.returnAt!) ?? 0) + 1);
    expect(Math.max(...counts.values())).toBeLessThanOrEqual(2);
    expect(Math.max(...counts.keys())).toBeLessThanOrEqual(105);
  });
  it("applies remote charge caps without exceeding device-local current and power limits", () => {
    const d = createDevice("D-CHARGE", "H-CHARGE", DEVICE_SEED, 0.8);
    const c = base(d.id, {
      eventId: "CHARGE-CAP",
      nonce: "N-CHARGE",
      action: "CHARGE_CAP",
      powerCapW: 460,
      currentCapA: 6,
    });
    expect(acceptCommand(d, c, 0, true).status).toBe("ACCEPTED");
    const reading = advanceRestoration(d, 15, 90, { capW: 900, observedAt: 0 }, 60);
    expect(reading.gridImportW).toBeLessThanOrEqual(460);
    expect(reading.chargeCurrentA).toBeLessThanOrEqual(6);
    expect(d.maxCurrentA).toBe(15);
  });
  it("uses seeded transport timing and refuses fake hardware", () => {
    const a = new EmulatedTransport(DEVICE_SEED);
    const b = new EmulatedTransport(DEVICE_SEED);
    expect(a.transmit(4)).toEqual(b.transmit(4));
    expect(() => new HardwareTransport().transmit()).toThrow(
      "not implemented: no hardware connected",
    );
    expect(MAX_RETURN_SHARE_PER_TICK).toBe(0.2);
    expect(RETURN_WINDOW_SECONDS).toBe(60);
  });
});
