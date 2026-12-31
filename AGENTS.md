# Kumbhakarna Grid-Edge Console — agent rules

This is a Lovable-synced TanStack Start repository. Keep the default branch and pushed history intact. Do not force-push, rebase, amend or squash commits already on main. Milestones should be implemented and validated sequentially. The project owner may explicitly authorize direct commits to main; follow the latest explicit user instruction.

## Product
A frontend-only prototype for Project Kumbhakarna. It demonstrates:
1. Smart Recharge: staggered, current-limited inverter charging after restoration to reduce distribution-transformer (DT) stress.
2. Battery-Switch: short, DISCOM-requested flexibility from existing home inverter batteries.
3. Reserve Guard: on-device eligibility rule that protects each household's backup reserve.
4. DISCOM M&V: device-metered delivery, smart-meter cross-check, randomised holdout and settlement.

## Stack and Lovable compatibility
- Detect and preserve the existing stack: TanStack Start, React, TypeScript, Vite, Tailwind v4, Bun, shadcn/ui.
- Routes use file-based routing under src/routes. Do not hand-edit src/routeTree.gen.ts; the build regenerates it.
- Interactive routes should use ssr:false and a lightweight pending component. Browser APIs only in effects, event handlers or client-only components.
- Do not change framework, router, bundler, build scripts, Vite plugins, Cloudflare/Nitro config, Tailwind setup, path aliases or root entry files.
- Do not add dependencies unless already present. Reuse Recharts, lucide-react and Vitest.

## Hard constraints
- Frontend only: no server functions, API routes, edge functions, database, authentication, Supabase, Lovable Cloud, environment variables, secrets or API keys.
- Only permitted network request: Open-Meteo forecast API, client-side, 6-second timeout, visible LIVE or SIMULATED clear-sky fallback badge. All other features must work offline.
- No Web Workers. Chunk long jobs and yield to the UI with progress/cancel controls.
- All random values must come from seeded mulberry32; same seed and inputs must reproduce the same result.
- Every number must carry a provenance label: PUBLISHED, TEAM MODEL, SIMULATED, ILLUSTRATIVE, LIVE or EMULATED. verified hardware/field provenance is reserved for independently verified hardware/field evidence and must not be used until such evidence exists. Never present model outputs as field results or sourced facts. EMULATED means device-emulator logic/contracts running in software without hardware validation.
- Persistent banner: “Prototype · simulated data · not connected to real devices or utility systems”.
- Schneider Electric logo is permitted only as hackathon credit in the header/footer. Do not use IIM Lucknow, DISCOM or OEM logos; use text credit only for those entities.
- No personal data, real device connection or utility-system connection.

## Model and safety rules
- Use common random numbers across restoration strategies.
- Use IEC 60076-7 difference equations for the transformer thermal model.
- Reserve Guard: projected post-event SOC must remain at or above the household reserve. Do not add event energy to reserve a second time.
- Distinguish contracted, available and delivered capacity.
- Charger staggering addresses restoration rebound; battery-switch relief addresses the evening ramp.
- Measure rebound; deferred recharge must not create a synchronised return to grid.
- Gate 0 requires OEM model-by-model confirmation of telemetry, charge-current control, forced battery mode (if used), latency, fallback, BMS, warranty, BIS and cybersecurity.
- Label all team-report results as TEAM MODEL and live engine output as SIMULATED. Device emulator output is EMULATED, not hardware validated. verified hardware/field provenance remains unused. Field performance remains TO VALIDATE until a pilot.

## Design
- Light, white/green, responsive from 360px to 1440px.
- Schneider-inspired palette: primary #009E4D, accent #3DCD58, deep #005C30, info #2F7FB5, warning #E39B1B, danger #C8423F, neutral #8C9C93. Define colors as theme tokens.
- Rounded-xl cards, generous whitespace, AA contrast, visible focus, labeled inputs, chart summaries and Indian number formatting.
- Charts render only on the client.

## Proof Lab (M2)
- The /proof route is client-only (ssr:false); WebCrypto runs only in effects or user handlers.
- Device-emulator output is EMULATED, not hardware validated. Use seeded mulberry32 and simulated-clock seconds; never use real timers in engine code.
- Device-local Reserve Guard, minimum SOC, opt-out, current/power limits, expiry, anti-replay, watchdog and offline fallback are safety barriers. Remote commands cannot lower household reserve.
- ECDSA P-256/SHA-256 session keys are ephemeral in memory. Never persist or transmit private keys. HardwareTransport must remain an explicit not-implemented stub.
- Keep fault-case definitions shared between Vitest and the Proof Lab UI.

## Quality gates
Run `bun install --frozen-lockfile`, `bun run typecheck`, `bun run build`, `bun run lint` and `bun run test`. Smoke-test all nine routes for HTTP 200. Responsive CSS contracts cover 360, 768, 1280 and 1440 px in Vitest. Pixel-level chart and layout review at those viewports remains a separate manual gate and must be recorded in `docs/M3_RESPONSIVE_ACCESSIBILITY.md`. Do not commit node_modules, dist, .output, .wrangler, .env files or OS files.
Every PR must state changes, commands/results, validation deltas, known gaps and a manual QA checklist.

## GitHub-only release and evidence workflow
- Do not use Lovable AI chat. Make all code changes through GitHub branches and pull requests; Lovable syncs and publishes the merged main branch.
- Every merge to main must bump src/data/release.ts and public/release.json together; the release consistency test must pass.
- Gate 0 remains NOT PASSED unless gate0Decision returns PASSED from complete, validated BENCH_TEST records for at least one candidate model. Public evidence, retail listings, app-store listings and emulator output never satisfy a critical row.
- Keep every candidate model status UNVERIFIED until OEM confirmation and physical bench evidence are recorded. Never fabricate bench records.
- Automated visual QA is evidence only. Manual visual sign-off remains open until docs/VISUAL_QA_RECORD.md is completed by a human reviewer.
- Work on feature branches and open PRs; do not push directly to main while M3 is in progress.

## DERMS interface contract
- Contract version `kumbhakarna-flex-api/0.1` (`src/engine/derms-contract.ts`, `docs/INTERFACE_CONTRACT.md`). It is in-memory only: no HTTP API, backend or utility connection.
- Field names may later map to OpenADR 2.0b / IEEE 2030.5. No standards compliance or conformance is claimed until conformance is tested.
- DERMS is the system of record for commitments. Payable = min(committed, verified) is a TEAM MODEL draft, subject to DISCOM agreement.
