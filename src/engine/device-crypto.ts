import type { DeviceCommand } from "./device";
import { hashSeed, mulberry32 } from "./rng";

function canonical(value: unknown): string {
  if (Array.isArray(value)) return "[" + value.map(canonical).join(",") + "]";
  if (value && typeof value === "object") {
    const object = value as Record<string, unknown>;
    return (
      "{" +
      Object.keys(object)
        .sort()
        .map((key) => JSON.stringify(key) + ":" + canonical(object[key]))
        .join(",") +
      "}"
    );
  }
  return JSON.stringify(value);
}
export function canonicalCommand(command: DeviceCommand): string {
  const { signature: _signature, ...unsigned } = command;
  return canonical(unsigned);
}
export async function createSessionKeyPair(
  subtle: SubtleCrypto = globalThis.crypto.subtle,
): Promise<CryptoKeyPair> {
  return subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, true, [
    "sign",
    "verify",
  ]) as Promise<CryptoKeyPair>;
}
export async function signDeviceCommand(
  command: DeviceCommand,
  privateKey: CryptoKey,
  subtle: SubtleCrypto = globalThis.crypto.subtle,
): Promise<DeviceCommand> {
  const bytes = new TextEncoder().encode(canonicalCommand(command));
  const signature = await subtle.sign({ name: "ECDSA", hash: "SHA-256" }, privateKey, bytes);
  return {
    ...command,
    signature: Array.from(new Uint8Array(signature), (b) => b.toString(16).padStart(2, "0")).join(
      "",
    ),
  };
}
export async function verifyDeviceCommand(
  command: DeviceCommand,
  publicKey: CryptoKey,
  subtle: SubtleCrypto = globalThis.crypto.subtle,
): Promise<boolean> {
  if (!command.signature || !/^[a-f0-9]+$/i.test(command.signature)) return false;
  const bytes = new TextEncoder().encode(canonicalCommand(command));
  const signature = new Uint8Array(
    command.signature.match(/.{2}/g)?.map((x) => Number.parseInt(x, 16)) ?? [],
  );
  return subtle.verify({ name: "ECDSA", hash: "SHA-256" }, publicKey, signature, bytes);
}
export interface DeviceTransport {
  transmit(sequence: number): { delivered: boolean; delaySeconds: number; receivedAt: number };
}
export class EmulatedTransport implements DeviceTransport {
  constructor(
    private readonly seed = 2026,
    private readonly delaySeconds = 1,
    private readonly dropRate = 0.02,
  ) {}
  transmit(sequence: number): { delivered: boolean; delaySeconds: number; receivedAt: number } {
    const random = mulberry32(hashSeed("transport:" + this.seed + ":" + sequence));
    const dropped = random() < this.dropRate;
    const delaySeconds = this.delaySeconds + Math.floor(random() * 4);
    return { delivered: !dropped, delaySeconds, receivedAt: sequence * 60 + delaySeconds };
  }
}
export class HardwareTransport implements DeviceTransport {
  transmit(): never {
    throw new Error("not implemented: no hardware connected");
  }
}

export class EmulatedDeviceKeyring {
  private readonly entries = new Map<string, { keyId: string; publicKey: CryptoKey }>();
  register(deviceId: string, keyId: string, publicKey: CryptoKey): void {
    this.entries.set(deviceId, { keyId, publicKey });
  }
  has(deviceId: string, keyId: string): boolean {
    return this.entries.get(deviceId)?.keyId === keyId;
  }
  async verify(
    command: DeviceCommand,
    subtle: SubtleCrypto = globalThis.crypto.subtle,
  ): Promise<boolean> {
    const entry = this.entries.get(command.deviceId);
    if (!entry || entry.keyId !== command.keyId) return false;
    return verifyDeviceCommand(command, entry.publicKey, subtle);
  }
}
