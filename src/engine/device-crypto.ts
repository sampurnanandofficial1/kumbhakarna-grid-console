import type { DeviceCommand } from "./device";

function canonical(value: unknown): string {
  if (Array.isArray(value)) return "[" + value.map(canonical).join(",") + "]";
  if (value && typeof value === "object") {
    const object = value as Record<string, unknown>;
    return "{" + Object.keys(object).sort().map((key) => JSON.stringify(key) + ":" + canonical(object[key])).join(",") + "}";
  }
  return JSON.stringify(value);
}
export function canonicalCommand(command: DeviceCommand): string {
  const { signature: _signature, ...unsigned } = command;
  return canonical(unsigned);
}
export async function createSessionKeyPair(subtle: SubtleCrypto = globalThis.crypto.subtle): Promise<CryptoKeyPair> {
  return subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, true, ["sign", "verify"]) as Promise<CryptoKeyPair>;
}
export async function signDeviceCommand(command: DeviceCommand, privateKey: CryptoKey, subtle: SubtleCrypto = globalThis.crypto.subtle): Promise<DeviceCommand> {
  const bytes = new TextEncoder().encode(canonicalCommand(command));
  const signature = await subtle.sign({ name: "ECDSA", hash: "SHA-256" }, privateKey, bytes);
  return { ...command, signature: Array.from(new Uint8Array(signature), (b) => b.toString(16).padStart(2, "0")).join("") };
}
export async function verifyDeviceCommand(command: DeviceCommand, publicKey: CryptoKey, subtle: SubtleCrypto = globalThis.crypto.subtle): Promise<boolean> {
  if (!command.signature || !/^[a-f0-9]+$/i.test(command.signature)) return false;
  const bytes = new TextEncoder().encode(canonicalCommand(command));
  const signature = new Uint8Array(command.signature.match(/.{2}/g)?.map((x) => Number.parseInt(x, 16)) ?? []);
  return subtle.verify({ name: "ECDSA", hash: "SHA-256" }, publicKey, signature, bytes);
}
export interface DeviceTransport {\n  transmit(sequence: number): { delivered: boolean; delaySeconds: number; receivedAt: number };\n}\nexport class EmulatedTransport implements DeviceTransport {
  constructor(private readonly seed = 2026, private readonly delaySeconds = 1, private readonly dropRate = 0.02) {}
  transmit(sequence: number): { delivered: boolean; delaySeconds: number; receivedAt: number } {
    let value = (this.seed ^ Math.imul(sequence + 1, 0x45d9f3b)) >>> 0;
    value = Math.imul(value ^ (value >>> 16), 0x45d9f3b) >>> 0;
    const random = (value >>> 0) / 4294967296;
    return { delivered: random >= this.dropRate, delaySeconds: this.delaySeconds + (value % 4), receivedAt: sequence * 60 + this.delaySeconds + (value % 4) };
  }
}
export class HardwareTransport {
  transmit(): never { throw new Error("not implemented: no hardware connected"); }
}
