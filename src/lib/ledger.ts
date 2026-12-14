import type { Cents, ISODate, LedgerCategory, LedgerEntry } from "./types";

export const CATEGORIES: LedgerCategory[] = ["Contribution", "Slot purchase", "Seller proceeds", "Payout", "Refund", "Adjustment"];

/**
 * Entries that count toward totals: voided entries and the adjustment lines
 * that reverse them cancel out, so both are left out. Each category is
 * summed on its own, so nothing is counted twice.
 */
export function effective(ledger: LedgerEntry[]): LedgerEntry[] {
  return ledger.filter((e) => !e.voided && !e.reverses);
}

export function inRange(e: { date: ISODate }, from?: ISODate, to?: ISODate) {
  return (!from || e.date >= from) && (!to || e.date <= to);
}

export interface CategoryTotal {
  category: LedgerCategory;
  in: Cents;
  out: Cents;
  count: number;
}

export function totalsByCategory(ledger: LedgerEntry[], from?: ISODate, to?: ISODate): { rows: CategoryTotal[]; in: Cents; out: Cents } {
  const map = new Map<LedgerCategory, CategoryTotal>(CATEGORIES.map((c) => [c, { category: c, in: 0, out: 0, count: 0 }]));
  let tin = 0,
    tout = 0;
  for (const e of effective(ledger)) {
    if (!inRange(e, from, to)) continue;
    const r = map.get(e.category)!;
    r.count++;
    if (e.direction === "in") {
      r.in += e.amount;
      tin += e.amount;
    } else {
      r.out += e.amount;
      tout += e.amount;
    }
  }
  return { rows: [...map.values()], in: tin, out: tout };
}

/** Download rows as CSV (Excel opens it). Values are escaped. */
export function downloadCSV(filename: string, header: string[], rows: (string | number)[][]) {
  const esc = (v: string | number) => {
    let s = String(v);
    if (/^[=+\-@]/.test(s)) s = `'${s}`; // avoid spreadsheet formula injection
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const csv = [header, ...rows].map((r) => r.map(esc).join(",")).join("\r\n");
  const blob = new Blob(["﻿" + csv], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export const centsPlain = (c: Cents) => (c / 100).toFixed(2);
