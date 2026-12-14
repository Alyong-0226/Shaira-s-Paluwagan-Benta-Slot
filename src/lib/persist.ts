"use client";

/**
 * Saves and loads the app data in Supabase.
 *
 * Every record lives in public.records (collection + id + JSON data). The app
 * keeps working on a full in-memory copy; after each action only the records
 * that changed are sent to public.apply_changes(), which saves them in one
 * transaction. The revision number stops an out-of-date browser tab from
 * overwriting newer data.
 */
import { defaultSettings, createEmpty } from "./seed";
import { supabase } from "./supabase";
import type { DB } from "./types";

type Collection = "people" | "groups" | "slots" | "contributions" | "payments" | "payouts" | "sales" | "ledger" | "audit" | "eventAlerts";

/** Collections the app grows with push() (oldest first) or unshift() (newest first). */
const OLDEST_FIRST: Collection[] = ["people", "groups", "slots", "contributions", "payouts"];
const NEWEST_FIRST: Collection[] = ["payments", "sales", "ledger", "audit", "eventAlerts"];
const ALL: Collection[] = [...OLDEST_FIRST, ...NEWEST_FIRST];

const keyOf = (c: Collection, r: unknown): string => (c === "eventAlerts" ? (r as { key: string }).key : (r as { id: string }).id);

export class StaleError extends Error {
  constructor() {
    super("stale_revision");
  }
}

export interface Loaded {
  db: DB;
  revision: number;
}

const PAGE = 1000;

export async function loadDb(): Promise<Loaded> {
  const sb = supabase();
  const st = await sb.from("app_state").select("revision, settings, alert_states, read_notifications").eq("id", 1).single();
  if (st.error) throw new Error(st.error.message);
  const rows: { collection: Collection; data: unknown; seq: number }[] = [];
  for (let from = 0; ; from += PAGE) {
    const r = await sb.from("records").select("collection, data, seq").order("seq", { ascending: true }).range(from, from + PAGE - 1);
    if (r.error) throw new Error(r.error.message);
    rows.push(...(r.data as typeof rows));
    if (r.data.length < PAGE) break;
  }
  const db = createEmpty();
  const bucket = db as unknown as Record<Collection, unknown[]>;
  for (const row of rows) bucket[row.collection]?.push(row.data);
  for (const c of NEWEST_FIRST) bucket[c].reverse();
  db.settings = { ...defaultSettings, ...((st.data.settings as object | null) ?? {}) };
  db.alertStates = (st.data.alert_states as DB["alertStates"]) ?? {};
  db.readNotifications = (st.data.read_notifications as string[]) ?? [];
  return { db, revision: Number(st.data.revision) };
}

/** Works out what changed between two copies of the data. */
export function diff(prev: DB, next: DB) {
  const upserts: { c: Collection; id: string; data: unknown }[] = [];
  const deletes: { c: Collection; id: string }[] = [];
  for (const c of ALL) {
    const before = new Map<string, string>();
    for (const r of (prev as unknown as Record<Collection, unknown[]>)[c]) before.set(keyOf(c, r), JSON.stringify(r));
    const items = (next as unknown as Record<Collection, unknown[]>)[c];
    // New records are sent oldest first so they get increasing sequence numbers.
    const ordered = NEWEST_FIRST.includes(c) ? [...items].reverse() : items;
    const seen = new Set<string>();
    for (const r of ordered) {
      const id = keyOf(c, r);
      seen.add(id);
      const json = JSON.stringify(r);
      if (before.get(id) !== json) upserts.push({ c, id, data: JSON.parse(json) });
    }
    for (const id of before.keys()) if (!seen.has(id)) deletes.push({ c, id });
  }
  const meta: Record<string, unknown> = {};
  if (JSON.stringify(prev.settings) !== JSON.stringify(next.settings)) meta.settings = next.settings;
  if (JSON.stringify(prev.alertStates) !== JSON.stringify(next.alertStates)) meta.alertStates = next.alertStates;
  if (JSON.stringify(prev.readNotifications) !== JSON.stringify(next.readNotifications)) meta.readNotifications = next.readNotifications;
  return { upserts, deletes, meta, empty: !upserts.length && !deletes.length && !Object.keys(meta).length };
}

/** Saves the changes from prev to next. Returns the new revision. */
export async function saveDiff(prev: DB, next: DB, revision: number): Promise<number> {
  const d = diff(prev, next);
  if (d.empty) return revision;
  const r = await supabase().rpc("apply_changes", { p_base: revision, p_upserts: d.upserts, p_deletes: d.deletes, p_meta: d.meta });
  if (r.error) {
    if (r.error.message.includes("stale_revision")) throw new StaleError();
    throw new Error(r.error.message);
  }
  return Number(r.data);
}
