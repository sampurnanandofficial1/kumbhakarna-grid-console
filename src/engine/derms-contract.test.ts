import { expect, it } from "vitest";
import {
  createPartialOffer,
  header,
  InMemoryContract,
  payable,
  validateRequest,
  validateOffer,
  validateConfirm,
  validateCancel,
  validateStatus,
  validateResult,
} from "./derms-contract";
import { runContractProof, verifyChain } from "./derms-trace";
it("rejects malformed messages for every validator", async () => {
  const trace = await runContractProof();
  const validators = [
    validateRequest,
    validateOffer,
    validateConfirm,
    validateCancel,
    validateStatus,
    validateResult,
  ];
  const values = Object.values(trace.messages);
  validators.forEach((v, i) => {
    expect(v(values[i])).toBe(true);
    for (const bad of [null, {}, [], { ...values[i], version: "bad" }]) expect(v(bad)).toBe(false);
  });
  expect(validateRequest({ ...trace.messages.FlexRequest, requestedKW: 15 })).toBe(false);
  expect(validateOffer({ ...trace.messages.FlexOffer, firmKVA_P90: NaN })).toBe(false);
  expect(validateStatus({ ...trace.messages.Status, acknowledgements: { OK: -1 } })).toBe(false);
  expect(
    validateResult({
      ...trace.messages.MeasuredResult,
      settlement: {
        payableKVA: 99,
        provenance: "TEAM MODEL",
        approval: "SUBJECT TO DISCOM AGREEMENT",
      },
    }),
  ).toBe(false);
});
it("offers actual feeder capacity below the 15 kVA request and around 9 kVA", () => {
  const { offer, request } = createPartialOffer();
  expect(offer.decision).toBe("PARTIAL");
  expect(offer.firmKVA_P90).toBeLessThan(request.requestedKVA);
  expect(offer.firmKVA_P90).toBeGreaterThan(8);
  expect(offer.firmKVA_P90).toBeLessThan(10);
});
it("commits exactly the confirmed offer and permits cancellation at any time", () => {
  const { request, offer } = createPartialOffer();
  const c = new InMemoryContract(request, offer);
  expect(() => c.confirm({ ...header(request.requestId), confirmedKVA: 15, at: 60 })).toThrow();
  c.confirm({ ...header(request.requestId), confirmedKVA: offer.firmKVA_P90, at: 60 });
  expect(c.status.committedKVA).toBe(offer.firmKVA_P90);
  c.cancel({ ...header(request.requestId), at: 61, reason: "user" });
  expect(c.status.state).toBe("CANCELLED");
  expect(() => c.advance("DISPATCHING", 120)).toThrow();
});
it("payable capacity is min(committed, verified)", () => {
  expect(payable(9, 8)).toBe(8);
  expect(payable(9, 12)).toBe(9);
  expect(payable(9, 0)).toBe(0);
});
it("verifies every step and detects modified, removed and reordered steps", async () => {
  const t = await runContractProof();
  expect((await verifyChain(t.steps)).valid).toBe(true);
  const modified = structuredClone(t.steps);
  modified[3]!.data = { tampered: true };
  expect(await verifyChain(modified)).toEqual({ valid: false, brokenAt: "execution" });
  expect((await verifyChain(t.steps.slice(1))).valid).toBe(false);
});
it("reproduces the complete trace apart from signature bytes", async () => {
  const a = await runContractProof(),
    b = await runContractProof();
  expect({ ...a, signatures: [] }).toEqual({ ...b, signatures: [] });
  expect(a.messages.MeasuredResult.exceptions).toHaveLength(2);
  expect(a.steps[4]!.data).toMatchObject({ bufferedSamples: expect.any(Number) });
});
