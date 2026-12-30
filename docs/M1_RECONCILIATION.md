# M1 evidence reconciliation

> **Provenance: SIMULATED.** This note records deterministic browser-engine outputs, not hardware measurements, field results, OEM results or DISCOM results. No model parameter was tuned to match the team model.

## Reproduction basis

- Seed: 2026.
- Restoration base cell: 60 runs; existing default inputs and model parameters.
- Scenario grid: 81 cells, formed by pre-load 70/80/90%, inverter share 30/50/70%, outage 1/2/4 hours and AC share 10/20/30%.
- Scenario strategy pair and metric: `NO_CONTROL` versus `SMART_DT_AWARE`; percentage reduction in overload energy per cell, followed by the median across 81 cell-level reductions.
- Scenario run counts: 4 and 20 per cell. Each run-count configuration uses the same seeded scenario-cell streams and is computed independently.
- Firm capacity: 200 seeded flex events at 25%, 40% and 60% enrolment.

## Headline engine values

| Metric | Engine output | Provenance |
|---|---:|---|
| Base-case overload-energy reduction | 49.11% | SIMULATED |
| Firm P90 at 25% / 40% / 60% enrolment | 9.02 / 14.46 / 21.15 kVA | SIMULATED |
| Base-cell validation metrics within indicative team-model tolerance | 28 / 30 | SIMULATED |
| 81-scenario median, 4 runs per cell | 42.33% (P10–P90: 19.57–94.65%) | SIMULATED |
| 81-scenario median, 20 runs per cell | 44.13% (P10–P90: 23.91–94.11%) | SIMULATED |

The 48% team-model median previously shown in the claims is not reproduced by this engine. The strategy pair, overload-energy reduction definition and 81-cell grid above are now explicit. The original team-model run notebook, random streams and aggregation procedure were not available for a like-for-like reproduction; therefore 48% remains a TEAM MODEL cross-check, not an engine headline. Increasing from 4 to 20 runs per cell moves the median from 42.33% to 44.13%, but does not explain the full difference to 48%.

## Largest sensitivity-grid deltas

Each row compares the engine's equal-weight mean over the nine outage/AC combinations for a pre-load/inverter-share pair against the corresponding `calibrationTargets.sensitivityGrid` team-model value. Delta = engine − team model. Values are shown in the native metric units.

### 4 runs per cell

| Pre-load | Inverter share | Strategy | Metric | Engine | Team model | Delta |
|---:|---:|---|---|---:|---:|---:|
| 90% | 30% | Transformer-aware | Overload energy (kVAh) | 85.61 | 53.00 | +32.61 |
| 90% | 30% | No control | Overload energy (kVAh) | 110.48 | 78.00 | +32.48 |
| 90% | 70% | Transformer-aware | Overload energy (kVAh) | 113.85 | 87.00 | +26.85 |
| 90% | 50% | Transformer-aware | Overload energy (kVAh) | 88.97 | 67.00 | +21.97 |
| 90% | 70% | No control | Overload energy (kVAh) | 188.23 | 169.00 | +19.23 |

### 20 runs per cell

| Pre-load | Inverter share | Strategy | Metric | Engine | Team model | Delta |
|---:|---:|---|---|---:|---:|---:|
| 90% | 30% | Transformer-aware | Overload energy (kVAh) | 78.81 | 53.00 | +25.81 |
| 90% | 30% | No control | Overload energy (kVAh) | 103.40 | 78.00 | +25.40 |
| 90% | 70% | Transformer-aware | Overload energy (kVAh) | 111.74 | 87.00 | +24.74 |
| 90% | 50% | Transformer-aware | Overload energy (kVAh) | 90.87 | 67.00 | +23.87 |
| 90% | 50% | No control | Overload energy (kVAh) | 137.11 | 118.00 | +19.11 |

The largest gaps cluster at 90% pre-load and are primarily overload-energy deltas. They are not corrected by tuning parameters. A definitive cause requires the original team-model cell-level outputs and exact integration/rounding definitions.

## The two existing Review rows

| Metric | Team model | Engine | Delta | Indicative tolerance | Assessment |
|---|---:|---:|---:|---:|---|
| Smart local · minutes above 120% | 4.00 min | 9.12 min | +5.12 min | ±3 min | Open |
| Counterfactual · overload energy | 7.70 kVAh | 10.62 kVAh | +2.92 kVAh | ±1.54 kVAh | Open |

### Smart local: aggregation definition is a material difference

The validation metric is the mean of each run's duration above 120%. A diagnostic count on the mean loading profile is not equivalent: thresholding the averaged profile can erase short overload periods that occurred in individual runs. The diagnostic mean-profile count for Smart local is zero, while the per-run mean remains 9.12 minutes. This explains why a chart/profile aggregation cannot be used as a substitute for the validation statistic; it does not establish that the 4.00-minute team target is correct. Keep the engine's per-run statistic and leave the cross-model delta Open pending the original team calculation.

### Counterfactual: no demonstrated implementation defect

The engine's per-run mean overload energy is 10.62 kVAh; integrating the mean profile gives approximately 10.04 kVAh. Neither reproduces the 7.70 kVAh team target. This points to a model-definition or input difference rather than a demonstrated software defect. The team implementation and intermediate traces are unavailable, so retain the engine calculation, do not alter parameters, and leave the delta Open.

## Commercial capacity cross-check

The Business Case retains its TEAM MODEL case inputs of 8.9 / 14.9 / 23.2 kVA. The engine's separate SIMULATED firm P90 outputs are 9.02 / 14.46 / 21.15 kVA at 25% / 40% / 60% enrolment. Do not silently substitute one series for the other. The Business Case may calculate ₹ per firm kW-year from the engine series using its existing economics function, but that is still modelled economics, not a tariff or approved settlement value.

## Remaining evidence needed

1. Original team-model scenario notebook, per-cell inputs, seeds, run counts and aggregation code to resolve 42%/44.13% versus 48%.
2. Original team-model per-run traces and exact definitions for Smart local minutes above 120% and counterfactual overload energy.
3. OEM model-by-model evidence for forced battery mode on healthy mains, current limiting, telemetry, firmware access, warranty and fallback.
4. Hardware-in-the-loop and utility/DISCOM pilot data before any verified hardware/field provenance classification or field-performance claim.
