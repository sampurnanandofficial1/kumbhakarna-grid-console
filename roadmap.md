# Current work

- M1: complete. Chart sizing, provenance guard, deterministic evidence reconciliation, positioning, no-export/PF disclosure, documentation and publication are in place.
- M2: implemented on `main`. Proof Lab route, deterministic device emulator, signed ECDSA P-256 commands, device-local Reserve Guard, offline/opt-out/watchdog handling, fleet staggered kill switch, Gate 0 matrix, 15 shared fault-injection cases, test-log generation and route smoke test. All outputs remain EMULATED; Gate 0 is NOT PASSED until OEM capability and hardware-in-the-loop evidence exist.
- M3: implementation on `main`. Responsive/accessibility hardening, accessible mobile navigation, reduced-motion/forced-colors support, responsive CSS contract tests and all-nine-route matching tests are implemented. Manual visual inspection at 360/768/1280/1440 px remains an explicit acceptance gate; see `docs/M3_RESPONSIVE_ACCESSIBILITY.md`.
- M4: excluded.
