import { severityRank } from "./domain";
import type { Alert, AlertState, DB } from "./types";
import type { Index } from "./domain";

export type AlertStatus = "open" | "acknowledged" | "resolved";
export interface AlertRow extends Alert {
  status: AlertStatus;
  read: boolean;
  state?: AlertState;
}

/** Derived alerts (live conditions) + logged events, with Admin's ack/resolve state. */
export function allAlerts(db: DB, idx: Index): AlertRow[] {
  const derived = idx.alerts.filter(
    (a) => (db.settings.notifyOverdue || !a.key.startsWith("overdue:")) && (db.settings.notifyPayouts || !a.key.startsWith("payout-due:"))
  );
  const rows: AlertRow[] = [...derived, ...db.eventAlerts].map((a) => {
    const state = db.alertStates[a.key];
    return { ...a, state, status: state?.status ?? "open", read: (db.readNotifications ?? []).includes(a.key) };
  });
  return rows.sort(
    (a, b) =>
      (a.status === "resolved" ? 1 : 0) - (b.status === "resolved" ? 1 : 0) ||
      severityRank[a.severity] - severityRank[b.severity] ||
      b.detectedAt.localeCompare(a.detectedAt)
  );
}

export function unresolved(rows: AlertRow[]) {
  return rows.filter((r) => r.status !== "resolved");
}

export function countBy(rows: AlertRow[]) {
  const c = { critical: 0, error: 0, warning: 0, info: 0 };
  for (const r of unresolved(rows)) c[r.severity]++;
  return c;
}
