export const GATE0_STATUS = "NOT PASSED" as const;
export const GATE0_MODEL = "OEM model (to be confirmed)";
export const GATE0_ROWS = [
  ["Charge-current limit and setpoint range", "SUPPORTED", "UNVERIFIED"],
  ["Forced battery mode while mains is healthy", "SUPPORTED", "UNVERIFIED"],
  ["Telemetry (power, SOC, mode)", "SUPPORTED", "UNVERIFIED"],
  ["Local event timer and expiry", "SUPPORTED", "UNVERIFIED"],
  ["Signed-command verification and device identity", "SUPPORTED", "UNVERIFIED"],
  ["Anti-replay", "SUPPORTED", "UNVERIFIED"],
  ["Watchdog and offline fallback", "SUPPORTED", "UNVERIFIED"],
  ["OTA with rollback", "UNSUPPORTED", "UNVERIFIED"],
  ["Battery-health (BMS) data", "UNVERIFIED", "UNVERIFIED"],
  ["Measured command-to-acknowledgement latency", "UNSUPPORTED", "UNVERIFIED"],
  ["Warranty sign-off", "UNSUPPORTED", "UNVERIFIED"],
  ["BIS", "UNVERIFIED", "UNVERIFIED"],
  ["Cyber security (IEC 62443 design reference)", "UNVERIFIED", "UNVERIFIED"],
] as const;
