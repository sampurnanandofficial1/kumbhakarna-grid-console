# M3 — Responsive and accessibility acceptance record

## Scope
M3 hardens the nine-route prototype for narrow/mobile, tablet and desktop layouts and improves keyboard navigation. It does not change the device emulator, dispatch logic, model parameters or evidence provenance.

## Implemented
- Mobile navigation exposes its expanded state and controlled navigation region to assistive technology.
- Escape closes the mobile navigation and returns focus to its trigger.
- Primary and mobile navigation landmarks have accessible labels.
- Mobile navigation has a bounded, scrollable viewport and minimum 40px link/reset targets.
- Dense evidence tables remain horizontally scrollable within their cards.
- Chart and table wrappers are constrained to their parent containers.
- Keyboard focus has a high-contrast visible outline.
- Reduced-motion and forced-colors preferences are respected.
- Narrow 360px-and-below layout overrides protect the header and Proof Lab KPI layout.
- Automated CSS responsive contracts cover 360px, 768px, 1280px and 1440px expectations.
- Route matching tests cover all nine application routes.

## Automated checks
The responsive contract tests are part of the existing Vitest suite and therefore run in the repository's quality-gates workflow. They verify the authored breakpoint and accessibility contracts; they are not a substitute for pixel-level browser rendering.

## Manual visual gate — still required
A human must still inspect the deployed application at 360px, 768px, 1280px and 1440px, including:
1. Overview and its KPI/chart layout.
2. Restoration Lab and its chart/tab controls.
3. 81 Scenarios and dense scenario table.
4. Flex Events, Household App and DISCOM Console.
5. Business Case and Method & Evidence.
6. Proof Lab, state diagrams and fault-injection table.
7. Mobile navigation open/close, Escape handling, focus visibility and keyboard-only traversal.

Record browser/device, viewport, pass/fail, screenshots and any defects before closing this gate. No real device, OEM, DISCOM or field validation is implied by M3.
