# DERMS interface contract — v0.1

## Scope and status

This is an in-memory, frontend-only interface contract for a future utility DERMS integration. It is not an HTTP API and does not create a backend, database, authentication flow or utility connection. All demonstration timestamps use the emulated clock. All device acknowledgements and meter values are EMULATED; synthetic feeder assumptions are SIMULATED.

Field names are designed so they can later map to OpenADR 2.0b / IEEE 2030.5; no standards compliance is claimed until conformance is tested.

## Message schema

| Message | Required fields | Meaning / authority |
|---|---|---|
| FlexRequest | requestId, issuedAt, transformerId, feederId, requestedKVA, requestedKW, window, priority, constraints, responseBy | DERMS request. feederId is currently the transformer code alias only; no real household-to-transformer mapping is implied. requestedKW = requestedKVA × PF 0.87 (TEAM MODEL). |
| FlexOffer | requestId, decision, firmKVA_P90, expectedKVA_P50, eligibleDevices, exclusions, holdoutShare, validUntil, assumptions | Conservative offer derived from feeder and device eligibility. FULL, PARTIAL or DECLINED. |
| Confirm | requestId, confirmedKVA, at | Confirms exactly the offered firm capacity. DERMS is the system of record for commitments. |
| Cancel | requestId, at, reason | Cancellation may be issued at any time; active local devices return safely under their local policy. |
| Status | requestId, state, at, committedKVA, acknowledgements | Lifecycle status and device acknowledgement counts grouped by reason. |
| MeasuredResult | requestId, deviceMeteredKVA, smartMeterCheckKVA, holdoutEstimateKVA, holdoutCI, emulatedTransformerMeterDeltaKVA, verifiedKVA, committedKVA, exceptions, settlement, auditTraceId | Kumbhakarna verification report. Delivered capacity is reported here; settlement is a draft only. |

All messages include version `kumbhakarna-flex-api/0.1` and a requestId. The implementation exports TypeScript message types and runtime validators in `src/engine/derms-contract.ts`.

## Example message sequence

The examples below illustrate shape and provenance, not an external protocol payload. Values are representative of the deterministic seed-2026 demonstration; the UI's schema panel renders its own runtime objects.

```json
{
  "FlexRequest": {
    "version": "kumbhakarna-flex-api/0.1",
    "requestId": "DERMS-2026",
    "transformerId": "DT-0412",
    "feederId": "DT-0412",
    "requestedKVA": 15,
    "requestedKW": 13.05,
    "priority": "HIGH",
    "constraints": { "minNoticeMin": 10, "maxDurationMin": 30 },
    "window": { "start": 600, "end": 1800 },
    "responseBy": 300,
    "issuedAt": 0
  },
  "FlexOffer": {
    "decision": "PARTIAL",
    "firmKVA_P90": "derived from the feeder and device engine",
    "expectedKVA_P50": "derived from the feeder and device engine",
    "holdoutShare": 0.1,
    "validUntil": 300
  },
  "Confirm": { "confirmedKVA": "must equal firmKVA_P90", "at": 60 },
  "Status": { "state": "CONFIRMED", "committedKVA": "equals confirmedKVA" },
  "MeasuredResult": {
    "verifiedKVA": "EMULATED verification output",
    "committedKVA": "DERMS-confirmed offer",
    "settlement": {
      "payableKVA": "min(committedKVA, verifiedKVA)",
      "provenance": "TEAM MODEL",
      "approval": "SUBJECT TO DISCOM AGREEMENT"
    }
  }
}
```

## Commitment, delivery and settlement

- **Committed capacity:** the DERMS-confirmed offer. DERMS is the system of record for commitments.
- **Delivered capacity:** Kumbhakarna's device/telemetry verification report. It remains EMULATED in this prototype.
- **Draft payable capacity:** `min(committedKVA, verifiedKVA)`, labelled TEAM MODEL and subject to DISCOM agreement. It is not a tariff, payment instruction or approved settlement rule.

## Pilot assumptions register

| Assumption | Current prototype treatment | Validation required before a pilot |
|---|---|---|
| Power factor | PF 0.87, TEAM MODEL; requested kW is derived | Agree metering convention and power-factor treatment with DISCOM/OEM. |
| Flexible demand | Behind-the-meter demand reduction only; no export | Confirm permitted operating modes and measurement boundary. |
| Household-to-transformer mapping | Synthetic mapping only; feederId is a transformer-code alias | Obtain validated, access-controlled mapping from DISCOM. |
| Settlement | Draft payable kVA = min(committed, verified), TEAM MODEL | Agree baseline, measurement, holdout, dispute and tariff methodology with DISCOM. |
| Holdout | SIMULATED 10% holdout | Agree statistical design, sample size and confidence interval methodology. |
| Consent and data retention | No real household data is collected or stored | Define explicit opt-in/opt-out, purpose limitation, minimisation, retention/deletion, access control and grievance processes under applicable DPDP requirements. |
| Device eligibility | Local Reserve Guard, battery health and communications checks in emulator | Validate per-model OEM capability, firmware, safety and HIL behaviour. |

## Lifecycle

`OFFERED → CONFIRMED → DISPATCHING → ACTIVE → COMPLETED`; failures may transition to `FAILED`. `CANCELLED` is available from any state. Confirmation must exactly match the offer and arrive by validUntil. Cancellation is accepted at any time. The in-memory handler rejects invalid transitions.

## Audit trace

The Proof Lab builds eight ordered steps: request, eligibility, signed-command, execution, exceptions, telemetry, verification and settlement. Each step contains an emulated-clock timestamp, EMULATED or SIMULATED provenance, previous-step SHA-256 and its own SHA-256. The trace can be verified and exported as JSON. ECDSA signature bytes are ephemeral and are excluded from the deterministic trace comparison; all seeded model outputs and trace content are deterministic for the same seed.

## Explicit limitations

No standards conformance, latency SLA, cybersecurity certification, OEM endorsement/affiliation, hardware validation, field efficacy or approved settlement is claimed. OEM candidate model cells remain UNVERIFIED until real bench records exist. Gate 0 remains NOT PASSED.
