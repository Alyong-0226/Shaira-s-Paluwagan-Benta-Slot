import type { Cents, Frequency, ISODate } from "./types";

/* ---------------------------------------------------------------- money --- */

const peso = new Intl.NumberFormat("en-PH", {
  style: "currency",
  currency: "PHP",
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

/** Format integer centavos as ₱1,000.00 */
export function formatPeso(cents: Cents): string {
  return peso.format(cents / 100);
}

/** Compact peso for small spaces: ₱1.2M, ₱20K */
export function formatPesoShort(cents: Cents): string {
  const v = cents / 100;
  if (Math.abs(v) >= 1_000_000) return `₱${(v / 1_000_000).toFixed(v % 1_000_000 === 0 ? 0 : 1)}M`;
  if (Math.abs(v) >= 10_000) return `₱${Math.round(v / 1000)}K`;
  return formatPeso(cents);
}

/**
 * Parse a user-typed peso string into integer centavos WITHOUT using
 * floating-point arithmetic. Returns null when invalid.
 * Accepts "1000", "1,000", "1000.5", "₱1,000.50".
 */
export function parsePeso(input: string): Cents | null {
  const s = input.replace(/[₱,\s]/g, "");
  if (!/^\d{1,9}(\.\d{0,2})?$/.test(s)) return null;
  const [whole, frac = ""] = s.split(".");
  return parseInt(whole, 10) * 100 + parseInt((frac + "00").slice(0, 2), 10);
}

/** Centavos → plain input string ("1000.00") */
export function centsToInput(cents: Cents): string {
  const sign = cents < 0 ? "-" : "";
  const a = Math.abs(cents);
  return `${sign}${Math.floor(a / 100)}.${String(a % 100).padStart(2, "0")}`;
}

/* ---------------------------------------------------------------- dates --- */

/** "Today" for the app. Uses the local calendar date. */
export function todayISO(): ISODate {
  const d = new Date();
  return toISO(d);
}

export function toISO(d: Date): ISODate {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

export function fromISO(iso: ISODate): Date {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(y, m - 1, d);
}

export function addDays(iso: ISODate, days: number): ISODate {
  const d = fromISO(iso);
  d.setDate(d.getDate() + days);
  return toISO(d);
}

/** Add months, clamping to the end of month (Jan 31 + 1 month = Feb 28). */
export function addMonths(iso: ISODate, months: number): ISODate {
  const [y, m, d] = iso.split("-").map(Number);
  const target = new Date(y, m - 1 + months, 1);
  const last = new Date(target.getFullYear(), target.getMonth() + 1, 0).getDate();
  target.setDate(Math.min(d, last));
  return toISO(target);
}

export function addPeriods(iso: ISODate, freq: Frequency, n: number): ISODate {
  return freq === "weekly" ? addDays(iso, n * 7) : addMonths(iso, n);
}

export function daysBetween(a: ISODate, b: ISODate): number {
  return Math.round((fromISO(b).getTime() - fromISO(a).getTime()) / 86_400_000);
}

const dateFmt = new Intl.DateTimeFormat("en-PH", { month: "short", day: "numeric", year: "numeric" });
const shortFmt = new Intl.DateTimeFormat("en-PH", { month: "short", day: "numeric" });
const dtFmt = new Intl.DateTimeFormat("en-PH", {
  month: "short",
  day: "numeric",
  year: "numeric",
  hour: "numeric",
  minute: "2-digit",
});

export function formatDate(iso?: ISODate | null): string {
  return iso ? dateFmt.format(fromISO(iso)) : "—";
}
export function formatDateShort(iso?: ISODate | null): string {
  return iso ? shortFmt.format(fromISO(iso)) : "—";
}
export function formatDateTime(iso?: string | null): string {
  return iso ? dtFmt.format(new Date(iso)) : "—";
}

export function relativeDays(iso: ISODate, today = todayISO()): string {
  const n = daysBetween(today, iso);
  if (n === 0) return "Today";
  if (n === 1) return "Tomorrow";
  if (n === -1) return "Yesterday";
  return n > 0 ? `In ${n} days` : `${-n} days ago`;
}

export function initials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]!.toUpperCase())
    .join("");
}

export function cn(...parts: (string | false | null | undefined)[]): string {
  return parts.filter(Boolean).join(" ");
}
