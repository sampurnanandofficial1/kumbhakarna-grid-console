# OEM technical request — Project Kumbhakarna

## Project summary
Kumbhakarna is a browser-only prototype exploring Smart Recharge (staggered, current-limited inverter recharge after restoration) and Battery-Switch (short-duration, opt-in flexibility while mains is healthy, with household reserve protection). Current outputs are SIMULATED or EMULATED only. No inverter, OEM cloud, meter or utility system is connected. Gate 0 is NOT PASSED; no model has been confirmed and no hardware test has started.

## Information requested for each proposed model
1. Local and cloud control and telemetry interface documentation, including authentication.
2. Charge-current setpoint range, resolution, accuracy and response time.
3. Whether battery mode can be forced while mains is healthy, transfer time and limitations.
4. Telemetry fields, sampling rate, accuracy and timestamp behaviour.
5. Local timers, event expiry and behaviour after reboot.
6. Behaviour on Wi-Fi/cloud/Internet loss during an accepted event.
7. Firmware update path, signing and rollback procedure.
8. Battery-health/BMS fields and protections exposed to an external controller.
9. Warranty position for supervised 15–30 minute flexibility events and repeated cycling.
10. BIS status and applicable model/variant certification.
11. Cybersecurity architecture, device identity, key management, update security and incident process (IEC 62443 as a reference).
12. Availability of a loan unit, bench support, test prerequisites and NDA requirements.

## Proposed candidate order
- Luminous Zelio WiFi 1100
- V-Guard Smart Pro 1200 / Smart Pro 1200 S Solar Wi-Fi + Bluetooth
- V-Guard Li-Smart 1300

These are team-proposed candidates only. All compatibility fields remain UNVERIFIED until OEM confirmation and bench evidence.

## Suggested outreach email
**Subject: Technical discussion and supervised evaluation request — inverter control and telemetry**

Dear [OEM technical team],

We are evaluating whether selected inverter models can safely support a research prototype for staggered post-restoration charging and short, opt-in flexibility events. The current prototype is software-only; we are not claiming device compatibility or field validation.

Could you help us confirm the control and telemetry capabilities listed in the attached request, and advise whether a loan unit and supervised bench support may be available? We are happy to work under an NDA and follow your safety, warranty and test requirements.

Regards,  
[Team contact]  
Project Kumbhakarna
