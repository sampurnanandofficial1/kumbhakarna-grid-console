# Hardware-in-the-loop test protocol (proposed)

**Status:** Proposed only. All criteria below are to be agreed with the OEM. No physical test has been run. Gate 0 remains NOT PASSED.

## Bench setup
Inverter under test and exact supported battery; programmable/resistive load; calibrated reference power meter/current measurement; switched mains supply; synchronized data logger; laptop running the future `HardwareTransport`; OEM documentation, firmware rollback path and emergency contact.

## Safety
A qualified electrician must supervise. Use isolation and protective equipment; respect battery, inverter, load and thermal limits. Agree stop criteria with the OEM before energising. Stop for abnormal heating, smell, noise, unstable output, unexpected transfer, battery alarm, communication anomaly or protection trip. Never bypass OEM protections.

## Proposed tests (criteria to agree with OEM)
| Test | Objective | Proposed pass criterion | Emulator mapping |
|---|---|---|---|
| H1 | Charge-current setpoint | Within ±10% within 60 s and held for 10 min | F1 |
| H2 | Restoration stagger | Jittered start and current-limited recharge after simulated outage | F2 |
| H3 | Forced battery mode with mains healthy | Grid import ≤5% of pre-event within 60 s, no load interruption, runs 15–30 min | F3 |
| H4 | Reserve stop on hardware | Never below household reserve | F4 |
| H5 | Event expiry with network cut mid-event | Device ends event on time | F5 |
| H6 | Stale, duplicate, forged and below-reserve commands | All rejected through actual command channel | F6–F9 |
| H7 | Kill switch | Return within 60 s | F10 |
| H8 | Opt-out | Ends within 60 s | F11 |
| H9 | Telemetry vs reference meter | Within ±5% | F12 |
| H10 | Command → receipt → execution → acknowledgement latency | At least 30 commands; report P50/P95, no SLA claim | F13 |
| H11 | Recovery after power cycle | Recovers correctly | F14–F15 |

## Recording
Record model ID, serial, firmware, test ID/date/operator, instruments and calibration dates, setup, raw-log reference, measured values and units, critical-row criteria, PASS/FAIL result and evidence kind `BENCH_TEST`. Keep raw logs immutable.

## Future HardwareTransport interface
The future adapter is expected to expose `connect()`, `sendCommand(command)`, `readTelemetry()`, `subscribeTelemetry(listener)` and `close()`. The current `HardwareTransport` intentionally throws `not implemented: no hardware connected`. Never substitute emulator responses for hardware responses.
