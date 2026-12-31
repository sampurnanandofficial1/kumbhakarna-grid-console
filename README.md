# Kumbhakarna Grid-Edge Console

**Live prototype:** [https://kumbhakarna-grid-console.lovable.app](https://kumbhakarna-grid-console.lovable.app)

A frontend-only simulation prototype for Project Kumbhakarna. It demonstrates restoration protection, short-duration inverter flexibility and a future-facing DERMS interface contract, with a household Reserve Guard protecting backup.

## The two control loops

1. **Smart Recharge — restoration protection.** After supply returns, coordinate inverter charger current and start times to reduce coincident post-outage charging and the restoration rebound peak. This addresses the restoration surge.
2. **Battery-Switch — short-duration flexibility.** On a DISCOM request, eligible homes briefly serve backed loads from existing inverter batteries. The on-device **Reserve Guard** checks projected post-event SOC against the household's reserve before dispatch. This addresses the evening ramp.

The loops solve different operating problems. Staggering recharge moves charging demand; it does not make the energy requirement disappear. Rebound is modelled explicitly. Contracted, available and delivered capacity are distinct.

## How to verify

1. Open the [live prototype](https://kumbhakarna-grid-console.lovable.app).
2. Go to **Restoration Lab**.
3. Select **Reproduce report base cell**.
4. Compare **No control** with **Smart Recharge · transformer-aware**.
5. Open the **Validation** tab to inspect report targets, simulated outputs, deltas and indicative tolerances.
6. Open **DISCOM Console** to inspect the DERMS request/offer/confirm flow.
7. Open **Proof Lab** to run the eight-step audit trace and verify its SHA-256 chain.

The Overview restoration chart is generated from the restoration engine using seed 2026 and 60 runs. Headline engine results are SIMULATED and are not field evidence. Its plotted series are mean loading at five-minute intervals, and its summary reports mean run-peak loading.

## Validation snapshot

The deterministic base-cell simulation (seed 2026, 60 runs) produces mean peak loading of **128.91%** for No control and **117.85%** for transformer-aware Smart Recharge. Mean overload energy is **45.72 kVAh** and **23.27 kVAh**, respectively. The 200-event flex model produces firm P90 estimates of **9.02 / 14.46 / 21.15 kVA** at 25% / 40% / 60% enrolment in the default synthetic population. These are **SIMULATED** estimates, not delivered capacity or field measurements. The base-case overload-energy reduction is **49.11% (SIMULATED)**. The default 81-scenario runner (4 runs/cell, seed 2026) has a **42.33% median reduction (SIMULATED; P10–P90: 19.57–94.65%)**. A separate 20-runs/cell sensitivity run gives 44.13%. The former 48% team-model reference is not reproduced and remains a TEAM MODEL cross-check, not an engine result. The base-cell validation cross-check has **28/30 metrics within indicative team-model tolerances (SIMULATED)**; two rows remain under review.

These are engine outputs, not field measurements. The base-cell comparison has two known report-review deltas: Smart local minutes above 120% is 9.1 vs 4.0 in the report; counterfactual overload energy is 10.6 vs 7.7 kVAh. They are disclosed model differences, not software errors or claims of calibration. See [docs/VALIDATION.md](docs/VALIDATION.md) for the complete metrics, deltas, tolerances, firm-capacity scenarios and rebound comparison.

## Provenance legend

- **PUBLISHED** — externally published source or reference.
- **TEAM MODEL** — calculations and assumptions from the team's case research.
- **SIMULATED** — output produced by the deterministic prototype engine.
- **ILLUSTRATIVE** — synthetic household, feeder or scenario used to demonstrate the interface.
- **LIVE** — live data from the explicitly identified source (currently the Open-Meteo forecast only).
- **EMULATED** — software device-emulator output; no hardware is connected or validated.
- **verified hardware/field provenance** — reserved for independently verified hardware or field evidence; not used in this prototype.

## About this prototype

- Nine-page experience: Overview, Restoration Lab, 81 Scenarios, Flex Events, Household App, DISCOM Console, Business Case, Method & Evidence and Proof Lab.
- Deterministic seeded browser simulation; no backend, database, authentication, API keys or personal data.
- Open-Meteo is the only permitted external request, used for the solar forecast with a six-second timeout and a modelled fallback.
- No live device, OEM cloud or utility-system connection. No field performance is claimed. Battery-Switch is behind-the-meter flexible demand (no export). The DERMS interface is an in-memory frontend contract only; it is not an HTTP API or utility integration. No Schneider Electric affiliation or endorsement is implied.
- Reserve Guard uses projected post-event SOC ≥ household reserve; event energy is not double-counted.
- Deferral value is a one-time timing benefit, not a recurring annual saving. BESS benchmarks represent different services and are not directly interchangeable.

## Proof Lab (M2 + Part 2)

The **Proof Lab** is a deterministic, software-only device emulator. It demonstrates ephemeral ECDSA P-256 signed commands, a device-local Reserve Guard, seeded transport timing, restoration charging and the preserved 15 shared fault-injection cases. Part 2 adds an eight-step request-to-settlement audit trace with SHA-256 chaining, tamper verification, JSON export and a printable settlement-ready draft. All device outputs remain EMULATED; synthetic assumptions remain SIMULATED. Gate 0 is **NOT PASSED** because no OEM inverter model, firmware access or hardware-in-the-loop setup is confirmed. OEM candidate model cells remain UNVERIFIED pending real bench records. No real inverter, OEM cloud or DISCOM connection is present. See [docs/PROOF_TEST_LOG.md](docs/PROOF_TEST_LOG.md) and [docs/INTERFACE_CONTRACT.md](docs/INTERFACE_CONTRACT.md). M3 responsive and keyboard-accessibility hardening remains subject to manual visual review; see [docs/M3_RESPONSIVE_ACCESSIBILITY.md](docs/M3_RESPONSIVE_ACCESSIBILITY.md).

## Team AA Jewels

- Sampurn Anand
- Mayank Kumar
- Zia Ur Rahman
- Keren Megha Tudu

IIM Lucknow · Yuva Yodha Energy Tech Hackathon by Schneider Electric · Challenge 03
