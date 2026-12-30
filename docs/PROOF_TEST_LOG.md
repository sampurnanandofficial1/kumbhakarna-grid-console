# Proof Lab — deterministic fault-injection log

- Seed: 2026
- Provenance: EMULATED · software-only; not hardware-validated
- Clock: simulated seconds; no wall-clock timing used by the engine
- Result: 15/15 passing

| Case | Fault | Expected | Observed | Result |
|---|---|---|---|---|
| F1 | Valid signed Battery-Switch above reserve | ACCEPTED; reserve protected | ACCEPTED; SOC 0.99 >= reserve 0.65 | PASS |
| F2 | Cloud disconnect mid-event | Completes locally; buffers telemetry; LOCAL_SAFE until reconnect | LOCAL_SAFE during outage; buffered 15; reconnect → GRID_NORMAL | PASS |
| F3 | Expired command | EXPIRED | EXPIRED | PASS |
| F4 | Duplicate event ID / nonce | Idempotent; executes once | same response object; 1 accepted event | PASS |
| F5 | Old nonce with new event ID | REPLAYED_NONCE | REPLAYED_NONCE | PASS |
| F6 | Tampered signature / unknown key | BAD_SIGNATURE / UNKNOWN_KEY; anomaly counter increments | BAD_SIGNATURE / UNKNOWN_KEY; anomaly count 2 | PASS |
| F7 | Dispatch below reserve | BELOW_RESERVE; remains GRID_NORMAL | BELOW_RESERVE; state GRID_NORMAL | PASS |
| F8 | Lower reserve or exceed device cap | POLICY_VIOLATION / CAP_ABOVE_LIMIT | POLICY_VIOLATION / CAP_ABOVE_LIMIT | PASS |
| F9 | Household opts out mid-event | HOUSEHOLD_OVERRIDE within one tick | HOUSEHOLD_OVERRIDE; state RETURNING | PASS |
| F10 | Signed CANCEL mid-event | CANCELLED; staggered return | ENDED_EARLY / CANCELLED; state RETURNING | PASS |
| F11 | Fleet kill switch | LOCKED_OUT until local reset; return stagger <= 60 s | 2/10 devices per return tick; all returned by 5s; remote command LOCKED_OUT | PASS |
| F12 | SOC falls faster than projected | RESERVE_REACHED; ended early | RESERVE_REACHED; SOC 0.99 | PASS |
| F13 | Stale transformer reading | Advisory cap ignored; local limit retained | cap applied: false; current 3.9 A | PASS |
| F14 | Firmware watchdog stall | WATCHDOG_RESET to normal inverter mode | WATCHDOG_RESET; state GRID_NORMAL | PASS |
| F15 | Policy version mismatch | POLICY_MISMATCH | POLICY_MISMATCH | PASS |

This log is generated from the same case definitions used by Vitest and the Proof Lab UI.
No inverter, OEM cloud or DISCOM system is connected. No latency SLA or field result is claimed.
