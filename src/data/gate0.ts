export const GATE0_MODELS = [
  {
    id: "luminous-zelio-wifi-1100",
    name: "Luminous Zelio WiFi 1100",
    rationale: "Priority 1: Luminous is a Schneider Electric group company.",
    outreach: { stage: "Not contacted", date: "", note: "" },
    unknowns: [
      "Remote charge-current limiting",
      "Forced battery mode while mains is healthy",
      "Third-party/cloud API",
    ],
    evidence: [
      { sourceId: "luminousParentPvMagazine", quote: "Luminous is part of Schneider Electric." },
      {
        sourceId: "luminousParentBatteriesInternational",
        quote: "Luminous became part of the Schneider Electric group in 2011.",
      },
      { sourceId: "luminousZelioRetail", quote: "Retail listing for Zelio WiFi 1100." },
      { sourceId: "luminousZelioApp", quote: "Zelio Wi-Fi app store listing." },
    ],
  },
  {
    id: "vguard-smart-pro-1200",
    name: "V-Guard Smart Pro 1200",
    rationale: "Priority 2: mobile-app control; selectable charging current is advertised.",
    outreach: { stage: "Not contacted", date: "", note: "" },
    unknowns: [
      "OEM-confirmed command interface",
      "Forced battery mode while mains is healthy",
      "Telemetry accuracy and sampling",
    ],
    evidence: [
      { sourceId: "vguardSmartProRetail", quote: "Retail listing for Smart Pro 1200." },
      {
        sourceId: "vguardSmartProSolarRetail",
        quote: "Retail listing for Smart Pro 1200 S Solar Wi-Fi + Bluetooth.",
      },
    ],
  },
  {
    id: "vguard-li-smart-1300",
    name: "V-Guard Li-Smart 1300",
    rationale: "Priority 3: app features appear closest to the proposed household controls.",
    outreach: { stage: "Not contacted", date: "", note: "" },
    unknowns: [
      "OEM-confirmed command interface",
      "Forced battery mode while mains is healthy",
      "Warranty position for short events",
    ],
    evidence: [{ sourceId: "vguardLiSmartProduct", quote: "Product page for Li-Smart 1300." }],
  },
] as const;
export const GATE0_OUTREACH_STAGES = [
  "Not contacted",
  "Contacted",
  "NDA",
  "Docs received",
  "Unit received",
  "Bench tested",
] as const;
export type Gate0OutreachStage = (typeof GATE0_OUTREACH_STAGES)[number];
export type Gate0ModelId = (typeof GATE0_MODELS)[number]["id"];
export const GATE0_ROWS = [
  {
    id: "charge-current-limit",
    capability: "Charge-current limit and setpoint range",
    emulator: "SUPPORTED",
    critical: true,
  },
  {
    id: "forced-battery-mode",
    capability: "Forced battery mode while mains is healthy",
    emulator: "SUPPORTED",
    critical: true,
  },
  {
    id: "telemetry",
    capability: "Telemetry (power, SOC, mode)",
    emulator: "SUPPORTED",
    critical: true,
  },
  {
    id: "local-event-expiry",
    capability: "Local event timer and expiry",
    emulator: "SUPPORTED",
    critical: true,
  },
  {
    id: "signed-command",
    capability: "Signed-command verification and device identity",
    emulator: "SUPPORTED",
    critical: true,
  },
  { id: "anti-replay", capability: "Anti-replay", emulator: "SUPPORTED", critical: false },
  {
    id: "watchdog-offline",
    capability: "Watchdog and offline fallback",
    emulator: "SUPPORTED",
    critical: false,
  },
  { id: "ota-rollback", capability: "OTA with rollback", emulator: "UNSUPPORTED", critical: false },
  {
    id: "bms-data",
    capability: "Battery-health (BMS) data",
    emulator: "UNVERIFIED",
    critical: false,
  },
  {
    id: "command-ack-latency",
    capability: "Measured command-to-acknowledgement latency",
    emulator: "UNSUPPORTED",
    critical: false,
  },
  { id: "warranty", capability: "Warranty sign-off", emulator: "UNSUPPORTED", critical: true },
  { id: "bis", capability: "BIS", emulator: "UNVERIFIED", critical: false },
  {
    id: "cyber-iec62443",
    capability: "Cyber security (IEC 62443 as reference)",
    emulator: "UNVERIFIED",
    critical: false,
  },
] as const;
export const GATE0_MODEL = "Candidate OEM models";
export const GATE0_CRITICAL_ROW_MAP = [
  ["charge-current-limit", "Charge-current limit and setpoint range"],
  ["forced-battery-mode", "Forced battery mode while mains is healthy"],
  ["telemetry", "Telemetry (power, SOC, mode)"],
  ["local-expiry-offline-fallback", "Local event timer and expiry"],
  ["authenticated-command-channel", "Signed-command verification and device identity"],
  ["warranty-signoff", "Warranty sign-off"],
] as const;
