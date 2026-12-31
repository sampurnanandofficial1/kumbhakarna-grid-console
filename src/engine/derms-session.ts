import type { AuditTrace } from "./derms-trace";
let trace: AuditTrace | null = null;
const listeners = new Set<() => void>();
export const getAuditTrace = () => trace;
export const subscribeAuditTrace = (fn: () => void) => {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
};
export function setAuditTrace(next: AuditTrace | null) {
  trace = next;
  listeners.forEach((fn) => fn());
}
