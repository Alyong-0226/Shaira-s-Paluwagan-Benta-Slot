/**
 * Pure business rules from the blueprint. No React, no I/O.
 * When the backend is built these rules move to the server unchanged;
 * the UI keeps using them only for previews.
 */
import { addDays, addPeriods, daysBetween, formatDate } from "./format";
import type {
  Alert,
  Cents,
  Contribution,
  DB,
  Group,
  GroupStoredStatus,
  ID,
  ISODate,
  Payout,
  Person,
  Slot,
  SlotSale,
} from "./types";

/* ------------------------------------------------- group calculations --- */

export interface GroupCalc {
  periods: number;
  dueDates: ISODate[];
  /** payout date per position (index 0 = position 1) */
  payoutDates: ISODate[];
  endDate: ISODate;
  pot: Cents;
  payoutPerSlot: Cents;
  totalPerSlot: Cents;
  expectedTotal: Cents;
}

/** Default schedule: one due date per period, starting on the start date, every week or month. */
export function generateDates(startDate: ISODate, frequency: Group["frequency"], count: number): ISODate[] {
  return Array.from({ length: Math.max(0, count) }, (_, i) => addPeriods(startDate, frequency, i));
}

/**
 * Group figures. By default periods = members, due dates follow the start date,
 * payout = contribution × members (− admin fee) and each position is paid on its
 * period's due date. Values the admin edited (dueDates, payoutDates, payoutAmount) win.
 */
export function calcGroup(
  g: Pick<Group, "contribution" | "frequency" | "slotCount" | "startDate" | "adminFee"> & Partial<Pick<Group, "dueDates" | "payoutDates" | "payoutAmount">>
): GroupCalc {
  const dueDates = g.dueDates?.length ? g.dueDates : generateDates(g.startDate, g.frequency, g.slotCount);
  const periods = dueDates.length;
  const payoutDates =
    g.payoutDates?.length === g.slotCount
      ? g.payoutDates
      : Array.from({ length: g.slotCount }, (_, i) => dueDates[i] ?? addPeriods(g.startDate, g.frequency, i));
  const pot = g.contribution * g.slotCount;
  return {
    periods,
    dueDates,
    payoutDates,
    endDate: dueDates[dueDates.length - 1] ?? g.startDate,
    pot,
    payoutPerSlot: g.payoutAmount ?? pot - g.adminFee,
    totalPerSlot: g.contribution * periods,
    expectedTotal: pot * periods,
  };
}

/* ------------------------------------------------------------ statuses --- */

/** Client-confirmed: only Paid, Unpaid, Overdue. A part-paid period stays Unpaid (or Overdue) until paid in full. */
export type ContributionStatus = "Paid" | "Overdue" | "Unpaid";
export type PayoutStatus = "Scheduled" | "Due" | "Released" | "Delayed";

/**
 * Client rule: Paid only once the admin approves it; Overdue as soon as the due
 * date has passed and it is still unpaid; otherwise Unpaid. (No grace period.)
 */
export function contributionStatus(c: Contribution, paid: Cents, today: ISODate): ContributionStatus {
  if (paid >= c.amountDue) return "Paid";
  if (daysBetween(c.dueDate, today) > 0) return "Overdue";
  return "Unpaid";
}

export function payoutStatus(p: Payout, today: ISODate): PayoutStatus {
  if (p.release) return "Released";
  const d = daysBetween(today, p.scheduledDate);
  if (d < 0) return "Delayed";
  if (d <= 7) return "Due";
  return "Scheduled";
}

/* --------------------------------------------------------------- index --- */

export interface SlotSummary {
  totalDue: Cents;
  paid: Cents;
  balance: Cents;
  nextDue: ISODate | null;
  overdueCount: number;
  overdueAmount: Cents;
}

export interface PersonSummary {
  isMember: boolean;
  isBuyer: boolean;
  slotsHeld: Slot[];
  paid: Cents;
  balance: Cents;
  overdueCount: number;
  overdueAmount: Cents;
  nextDue: ISODate | null;
  incomplete: boolean;
}

export interface Index {
  today: ISODate;
  person: Map<ID, Person>;
  group: Map<ID, Group>;
  slot: Map<ID, Slot>;
  payoutBySlot: Map<ID, Payout>;
  contributionsBySlot: Map<ID, Contribution[]>;
  paid: Map<ID, Cents>;
  cStatus: Map<ID, ContributionStatus>;
  pStatus: Map<ID, PayoutStatus>;
  groupStatus: Map<ID, GroupStoredStatus>;
  slotSummary: Map<ID, SlotSummary>;
  personSummary: Map<ID, PersonSummary>;
  /** the live (non-cancelled) sale on a slot, if any */
  activeSale: Map<ID, SlotSale>;
  alerts: Alert[];
}

export function buildIndex(db: DB, today: ISODate): Index {
  const person = new Map(db.people.map((p) => [p.id, p]));
  const group = new Map(db.groups.map((g) => [g.id, g]));
  const slot = new Map(db.slots.map((s) => [s.id, s]));
  const payoutBySlot = new Map(db.payouts.map((p) => [p.slotId, p]));

  const paid = new Map<ID, Cents>();
  for (const pay of db.payments) {
    if (pay.voided) continue;
    for (const a of pay.allocations) paid.set(a.contributionId, (paid.get(a.contributionId) ?? 0) + a.amount);
  }

  const contributionsBySlot = new Map<ID, Contribution[]>();
  const cStatus = new Map<ID, ContributionStatus>();
  for (const c of db.contributions) {
    const list = contributionsBySlot.get(c.slotId) ?? [];
    list.push(c);
    contributionsBySlot.set(c.slotId, list);
    cStatus.set(c.id, contributionStatus(c, paid.get(c.id) ?? 0, today));
  }
  for (const list of contributionsBySlot.values()) list.sort((a, b) => a.period - b.period);

  const pStatus = new Map(db.payouts.map((p) => [p.id, payoutStatus(p, today)]));

  const groupStatus = new Map<ID, GroupStoredStatus>();
  for (const g of db.groups) {
    const slots = db.slots.filter((s) => s.groupId === g.id);
    const payouts = db.payouts.filter((p) => p.groupId === g.id);
    let st: GroupStoredStatus;
    // no member limit: Open until the start date (or while nobody has joined), then Active
    if (g.status) st = g.status;
    else if (payouts.length > 0 && payouts.every((p) => p.release)) st = "Completed";
    else if (daysBetween(g.startDate, today) >= 0 && slots.length > 0) st = "Active";
    else st = "Open";
    groupStatus.set(g.id, st);
  }

  const slotSummary = new Map<ID, SlotSummary>();
  for (const s of db.slots) {
    const list = contributionsBySlot.get(s.id) ?? [];
    let totalDue = 0,
      pd = 0,
      overdueCount = 0,
      overdueAmount = 0;
    let nextDue: ISODate | null = null;
    for (const c of list) {
      const p = paid.get(c.id) ?? 0;
      totalDue += c.amountDue;
      pd += Math.min(p, c.amountDue);
      const st = cStatus.get(c.id);
      if (st === "Overdue") {
        overdueCount++;
        overdueAmount += c.amountDue - p;
      }
      if (st !== "Paid" && !nextDue) nextDue = c.dueDate;
    }
    slotSummary.set(s.id, { totalDue, paid: pd, balance: totalDue - pd, nextDue, overdueCount, overdueAmount });
  }

  const activeSale = new Map<ID, SlotSale>();
  for (const sale of db.sales) if (sale.status !== "Cancelled") activeSale.set(sale.slotId, sale);

  const personSummary = new Map<ID, PersonSummary>();
  for (const p of db.people) {
    const myContribs = db.contributions.filter((c) => c.payerId === p.id);
    let pd = 0,
      due = 0,
      overdueCount = 0,
      overdueAmount = 0;
    let nextDue: ISODate | null = null;
    for (const c of myContribs) {
      const amt = Math.min(paid.get(c.id) ?? 0, c.amountDue);
      pd += amt;
      due += c.amountDue;
      const st = cStatus.get(c.id);
      if (st === "Overdue") {
        overdueCount++;
        overdueAmount += c.amountDue - amt;
      }
      if (st !== "Paid" && (!nextDue || c.dueDate < nextDue)) nextDue = c.dueDate;
    }
    personSummary.set(p.id, {
      isMember: db.slots.some((s) => s.originalMemberId === p.id),
      isBuyer: db.sales.some((s) => s.buyerId === p.id && s.status !== "Cancelled"),
      slotsHeld: db.slots.filter((s) => s.holderId === p.id),
      paid: pd,
      balance: due - pd,
      overdueCount,
      overdueAmount,
      nextDue,
      incomplete: !p.contactNumber.trim() || !p.messengerName.trim(),
    });
  }

  const idx: Index = {
    today,
    person,
    group,
    slot,
    payoutBySlot,
    contributionsBySlot,
    paid,
    cStatus,
    pStatus,
    groupStatus,
    slotSummary,
    personSummary,
    activeSale,
    alerts: [],
  };
  idx.alerts = deriveAlerts(db, idx);
  return idx;
}

/* ----------------------------------------------------------- Benta Slot --- */

/** Blueprint "Eligibility rules". Returns the reasons a slot cannot be sold (empty = eligible). */
export function saleBlockers(db: DB, idx: Index, slotId: ID, ignoreSaleId?: ID): string[] {
  const reasons: string[] = [];
  const s = idx.slot.get(slotId);
  if (!s) return ["Slot not found."];
  const payout = idx.payoutBySlot.get(slotId);
  const g = idx.group.get(s.groupId)!;
  const gs = idx.groupStatus.get(g.id);
  if (!s.holderId) reasons.push("The slot has no member assigned.");
  if (!payout || payout.release) reasons.push("The payout has already been released.");
  else if (daysBetween(idx.today, payout.scheduledDate) <= 0) reasons.push("The payout date is not in the future.");
  if (gs !== "Active" && gs !== "Full") reasons.push(`The group is ${gs}; only Active or Full groups can sell slots.`);
  const sold = db.sales.some(
    (x) => x.slotId === slotId && x.id !== ignoreSaleId && (x.status === "Transferred" || x.status === "Completed")
  );
  if (sold) reasons.push("This slot has already been sold once.");
  const pending = db.sales.some(
    (x) => x.slotId === slotId && x.id !== ignoreSaleId && (x.status === "Available" || x.status === "Reserved")
  );
  if (pending) reasons.push("Another sale is already pending on this slot.");
  const arrears = sellerArrears(db, idx, slotId);
  if (arrears.length > 0)
    reasons.push(`The seller has ${arrears.length} unpaid contribution(s) due before today on this slot.`);
  return reasons;
}

export function sellerArrears(db: DB, idx: Index, slotId: ID): Contribution[] {
  const s = idx.slot.get(slotId);
  if (!s) return [];
  return (idx.contributionsBySlot.get(slotId) ?? []).filter(
    (c) => c.payerId === (s.originalMemberId ?? s.holderId) && c.dueDate < idx.today && idx.cStatus.get(c.id) !== "Paid"
  );
}

/** Contributions still to be paid from `date` on. The seller keeps paying these after a Benta Slot transfer. */
export function takeoverContributions(idx: Index, slotId: ID, date: ISODate): Contribution[] {
  return (idx.contributionsBySlot.get(slotId) ?? []).filter(
    (c) => c.dueDate >= date && idx.cStatus.get(c.id) !== "Paid"
  );
}

/** Unpaid contributions of a person in a group, due on or before `date`. */
export function arrearsInGroup(db: DB, idx: Index, personId: ID, groupId: ID, date: ISODate): Contribution[] {
  return db.contributions.filter(
    (c) => c.groupId === groupId && c.payerId === personId && c.dueDate <= date && idx.cStatus.get(c.id) !== "Paid"
  );
}

export function remainingOn(idx: Index, c: Contribution): Cents {
  return Math.max(0, c.amountDue - (idx.paid.get(c.id) ?? 0));
}

/* -------------------------------------------------------------- alerts --- */

function deriveAlerts(db: DB, idx: Index): Alert[] {
  const out: Alert[] = [];
  const name = (id: ID | null | undefined) => (id ? idx.person.get(id)?.fullName ?? "Unknown" : "Unassigned");
  const ts = (d: ISODate) => `${d}T08:00:00`;

  // Overdue contributions, one alert per slot + payer
  const overdue = new Map<string, { c: Contribution[]; amount: Cents }>();
  for (const c of db.contributions) {
    if (idx.cStatus.get(c.id) !== "Overdue" || idx.group.get(c.groupId)?.archived) continue;
    const k = `${c.slotId}:${c.payerId}`;
    const e = overdue.get(k) ?? { c: [], amount: 0 };
    e.c.push(c);
    e.amount += remainingOn(idx, c);
    overdue.set(k, e);
  }
  for (const [k, e] of overdue) {
    const first = e.c[0];
    const g = idx.group.get(first.groupId)!;
    const s = idx.slot.get(first.slotId)!;
    out.push({
      key: `overdue:${k}:${e.c.map((c) => c.period).join("-")}`,
      severity: "warning",
      title: "Contribution overdue",
      description: `${name(first.payerId)} has ${e.c.length} unpaid contribution(s) past the due date in ${g.name} (position ${s.position}), totalling ₱${(e.amount / 100).toLocaleString("en-PH", { minimumFractionDigits: 2 })}. Approve the payment once it arrives.`,
      module: "Payments",
      href: first.payerId ? `/people/${first.payerId}` : `/groups/${g.id}`,
      recordLabel: `${name(first.payerId)} · ${g.name}`,
      detectedAt: ts(addDays(first.dueDate, 1)),
      kind: "derived",
    });
  }

  for (const p of db.payouts) {
    const st = idx.pStatus.get(p.id);
    const g = idx.group.get(p.groupId)!;
    if (g.archived) continue;
    const s = idx.slot.get(p.slotId)!;
    const label = `${g.name} · position ${s.position}`;
    if (st === "Delayed") {
      out.push({
        key: `payout-delayed:${p.id}`,
        severity: "error",
        title: "Payout delayed",
        description: `The payout of ${label} to ${name(s.holderId)} was scheduled for ${formatDate(p.scheduledDate)} and has not been released yet.`,
        module: "Payouts",
        href: `/payouts?focus=${p.id}`,
        recordLabel: label,
        detectedAt: ts(addDays(p.scheduledDate, 1)),
        kind: "derived",
      });
    } else if (st === "Due") {
      const today = daysBetween(idx.today, p.scheduledDate) === 0;
      out.push({
        key: `payout-due:${p.id}`,
        severity: today ? "warning" : "info",
        title: today ? "Payout due today" : "Upcoming payout",
        description: `${label} pays ${name(s.holderId)} on ${formatDate(p.scheduledDate)}.`,
        module: "Payouts",
        href: `/payouts?focus=${p.id}`,
        recordLabel: label,
        detectedAt: ts(addDays(p.scheduledDate, -7)),
        kind: "derived",
      });
    }
    if (!s.holderId && idx.groupStatus.get(g.id) === "Active") {
      out.push({
        key: `payout-norecipient:${p.id}`,
        severity: "error",
        title: "Payout with no assigned recipient",
        description: `${label} has no holder, but the group is already Active. Assign the slot through a recorded change.`,
        module: "Groups",
        href: `/groups/${g.id}`,
        recordLabel: label,
        detectedAt: ts(g.startDate),
        kind: "derived",
      });
    }
  }

  for (const sale of db.sales) {
    const s = idx.slot.get(sale.slotId)!;
    const g = idx.group.get(s.groupId)!;
    const label = `${g.name} · position ${s.position}`;
    if (sale.status === "Reserved") {
      out.push({
        key: `sale-reserved:${sale.id}`,
        severity: "warning",
        title: "Reserved slot waiting for buyer payment",
        description: `${name(sale.buyerId)} reserved ${label}. Click Record buyer payment once they pay, or cancel the reservation.`,
        module: "Benta Slot",
        href: `/benta-slot?focus=${sale.id}`,
        recordLabel: label,
        detectedAt: ts(sale.reservedAt ?? sale.listedAt),
        kind: "derived",
      });
    }
    if ((sale.status === "Transferred" || sale.status === "Completed") && !sale.sellerPaid) {
      out.push({
        key: `sale-proceeds:${sale.id}`,
        severity: "warning",
        title: "Seller proceeds not yet paid",
        description: `${name(sale.sellerId)} has not been paid the selling price for ${label}. Send it and click Mark Seller Paid.`,
        module: "Benta Slot",
        href: `/benta-slot?focus=${sale.id}`,
        recordLabel: label,
        detectedAt: ts(sale.transferredAt ?? sale.listedAt),
        kind: "derived",
      });
    }
    if (sale.status === "Transferred" && sale.transferredAt) {
      if (s.holderId !== sale.buyerId) {
        out.push({
          key: `sale-integrity:${sale.id}`,
          severity: "critical",
          title: "Payout not pointing to the buyer",
          description: `${label} was transferred to ${name(sale.buyerId)}, but the payout still points to someone else. Review the slot before releasing any money.`,
          module: "Benta Slot",
          href: `/groups/${g.id}`,
          recordLabel: label,
          detectedAt: ts(sale.transferredAt),
          kind: "derived",
        });
      }
    }
  }

  // People record quality
  const seen = new Map<string, Person>();
  for (const p of db.people) {
    if (!p.active) continue;
    const ps = idx.personSummary.get(p.id)!;
    if (ps.incomplete) {
      out.push({
        key: `person-incomplete:${p.id}`,
        severity: "warning",
        title: "Incomplete person record",
        description: `${p.fullName} is missing ${[!p.contactNumber.trim() && "a contact number", !p.messengerName.trim() && "a Messenger name"].filter(Boolean).join(" and ")}. Add it so you can reach them about payments.`,
        module: "People",
        href: `/people/${p.id}`,
        recordLabel: p.fullName,
        detectedAt: ts(p.createdAt),
        kind: "derived",
      });
    }
    const norm = p.fullName.toLowerCase().replace(/\s+/g, " ").trim();
    const dup = seen.get(norm);
    if (dup) {
      out.push({
        key: `person-dup:${dup.id}:${p.id}`,
        severity: "warning",
        title: "Possible duplicate person",
        description: `${p.fullName} appears twice in People. Check whether both records are the same person.`,
        module: "People",
        href: `/people/${p.id}`,
        recordLabel: p.fullName,
        detectedAt: ts(p.createdAt),
        kind: "derived",
      });
    } else seen.set(norm, p);
  }

  return out;
}

export const severityRank: Record<Alert["severity"], number> = { critical: 0, error: 1, warning: 2, info: 3 };

/* ------------------------------------------------ member-in-group view --- */

/** Client's three payment statuses for one member in one group (one slot). */
export type MemberPayStatus = "Paid" | "Unpaid" | "Overdue";

/**
 * Overdue if any period is past due and unpaid; otherwise the status of the
 * current period (Paid once recorded, Unpaid while not yet paid). A slot whose
 * every period is paid is Paid.
 */
export function slotPaymentStatus(idx: Index, slotId: ID): { status: MemberPayStatus; current: Contribution | null } {
  const list = idx.contributionsBySlot.get(slotId) ?? [];
  const overdue = list.find((c) => idx.cStatus.get(c.id) === "Overdue");
  if (overdue) return { status: "Overdue", current: overdue };
  const current = list.find((c) => idx.cStatus.get(c.id) !== "Paid" && c.dueDate <= idx.today) ?? list.find((c) => c.dueDate >= idx.today) ?? null;
  if (!current || idx.cStatus.get(current.id) === "Paid") return { status: "Paid", current };
  return { status: "Unpaid", current };
}

/** When the current holder joined: the Benta Slot transfer date for a buyer, else the assignment date. */
export function slotJoinedAt(db: DB, idx: Index, s: Slot): ISODate | null {
  if (s.holderId && s.originalMemberId && s.holderId !== s.originalMemberId) {
    const sale = db.sales.find((x) => x.slotId === s.id && x.buyerId === s.holderId && x.transferredAt);
    if (sale?.transferredAt) return sale.transferredAt;
  }
  return s.joinedAt ?? idx.group.get(s.groupId)?.createdAt ?? null;
}
