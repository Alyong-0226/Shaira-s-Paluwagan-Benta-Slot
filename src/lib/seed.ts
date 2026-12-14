/**
 * Sample data so every page shows example records. Dates are relative to
 * today, so statuses (Paid, Unpaid, Overdue) and payout dates always make sense.
 * Follows the current rules: no usernames, only Paid / Unpaid / Overdue,
 * groups without a member limit, and one archived group.
 * Replace with API calls when the backend is ready.
 */
import { calcGroup } from "./domain";
import { addDays, addPeriods, formatPeso, todayISO } from "./format";
import { addMemberSlot } from "./records";
import type { ActivityCategory, AuditLog, Cents, DB, Group, ID, ISODate, LedgerEntry, Payment, PaymentMethod, Person, Settings } from "./types";

export const defaultSettings: Settings = {
  adminName: "Shaira",
  adminEmail: "admin@shairaspaluwagan.test",
  businessName: "Shaira's Paluwagan and Benta Slot",
  businessContact: "0917 000 0000",
  businessEmail: "hello@shairaspaluwagan.test",
  defaultFrequency: "weekly",
  defaultGraceDays: 0,
  defaultAdminFee: 0,
  paymentMethods: ["GCash", "Bank transfer", "Cash", "Other"],
  allowPartial: false,
  sessionTimeoutMinutes: 30,
  notifyOverdue: true,
  notifyPayouts: true,
};

const ADMIN = "Shaira (Admin)";
const peso = (n: number): Cents => n * 100;

/** Empty starting data: no members, groups or records, just the default settings. */
export function createEmpty(): DB {
  return {
    people: [],
    groups: [],
    slots: [],
    contributions: [],
    payments: [],
    payouts: [],
    sales: [],
    ledger: [],
    audit: [],
    eventAlerts: [],
    alertStates: {},
    readNotifications: [],
    settings: { ...defaultSettings },
  };
}

/** Sample data for demos. Not loaded by the app; swap createEmpty for this in store.tsx to bring it back. */
export function createSeed(): DB {
  const today = todayISO();
  let n = 0;
  const id = (prefix: string) => `${prefix}-S${String(++n).padStart(4, "0")}`;
  const at = (date: ISODate, hour = 9) => `${date}T${String(hour).padStart(2, "0")}:${String((n * 7) % 60).padStart(2, "0")}:00`;

  const d: DB = {
    people: [],
    groups: [],
    slots: [],
    contributions: [],
    payments: [],
    payouts: [],
    sales: [],
    ledger: [],
    audit: [],
    eventAlerts: [],
    alertStates: {},
    readNotifications: [],
    settings: { ...defaultSettings },
  };

  const nameOf = (pid: ID) => d.people.find((x) => x.id === pid)!.fullName;
  const log = (date: ISODate, category: ActivityCategory, action: AuditLog["action"], entity: string, summary: string, extra: Partial<AuditLog> = {}) =>
    d.audit.push({ id: id("AUD"), at: at(date, 10), admin: ADMIN, action, entity, summary, category, ...extra });
  const ledger = (e: Omit<LedgerEntry, "id" | "createdAt">) => d.ledger.push({ ...e, id: id("LED"), createdAt: at(e.date, 11) });

  /* ---------------------------------------------------------- people --- */
  const person = (fullName: string, contactNumber: string, messengerName: string, createdAt: ISODate, address?: string): ID => {
    const p: Person = { id: id("PER"), fullName, contactNumber, messengerName, address, active: true, createdAt };
    d.people.push(p);
    log(createdAt, "Members", "create", "Person", `Added member ${fullName}`, { entityId: p.id, personId: p.id });
    return p.id;
  };
  const reg = addDays(today, -60);
  const P = {
    maria: person("Maria Santos", "0917 123 4567", "Maria Santos", reg, "Quezon City"),
    ana: person("Ana Reyes", "0918 234 5678", "Ana Reyes", reg),
    jose: person("Jose Dela Cruz", "0919 345 6789", "Jose DC", reg),
    liza: person("Liza Mendoza", "0920 456 7890", "Liza Mendoza", reg),
    carlo: person("Carlo Bautista", "0921 567 8901", "Carlo B.", reg),
    grace: person("Grace Villanueva", "0922 678 9012", "Grace V.", reg),
    mark: person("Mark Garcia", "0923 789 0123", "Mark Garcia", reg),
    joy: person("Joy Ramos", "0927 890 1234", "Joy Ramos", reg),
    paolo: person("Paolo Torres", "0928 901 2345", "Paolo Torres", reg),
    rina: person("Rina Aquino", "0929 012 3456", "Rina Aquino", reg),
    elena: person("Elena Castro", "0930 123 4567", "Elena Castro", addDays(today, -130)),
    ramon: person("Ramon Flores", "0931 234 5678", "Ramon Flores", addDays(today, -130)),
    nina: person("Nina Lopez", "0932 345 6789", "Nina Lopez", addDays(today, -130)),
    teresa: person("Teresa Navarro", "0933 456 7890", "", addDays(today, -40)),
    dennis: person("Dennis Ocampo", "0934 567 8901", "Dennis Ocampo", addDays(today, -40)),
    ben: person("Ben Cruz", "0935 678 9012", "Ben Cruz", addDays(today, -10)),
    lorna: person("Lorna Diaz", "0936 789 0123", "Lorna Diaz", addDays(today, -6)),
    vic: person("Vic Salazar", "0937 890 1234", "Vic Salazar", addDays(today, -4)),
    kris: person("Kris Pascual", "0938 901 2345", "Kris Pascual", addDays(today, -230)),
    alma: person("Alma Ferrer", "0939 012 3456", "Alma Ferrer", addDays(today, -230)),
  };

  /* ---------------------------------------------------------- groups --- */
  const group = (name: string, contribution: number, frequency: Group["frequency"], startDate: ISODate, members: ID[], createdAt: ISODate, description?: string) => {
    const g: Group = { id: id("GRP"), name, description, contribution: peso(contribution), frequency, slotCount: 0, startDate, adminFee: 0, graceDays: 0, createdAt };
    d.groups.push(g);
    log(createdAt, "Paluwagan Groups", "create", "Group", `Created ${name}: ${formatPeso(g.contribution)} ${frequency}`, { entityId: g.id, groupId: g.id, amount: g.contribution });
    for (const pid of members) {
      const s = addMemberSlot(d, g.id, pid, createdAt, id);
      log(createdAt, "Paluwagan Groups", "edit", "Group", `Added ${nameOf(pid)} to ${name} at position ${s.position}`, { entityId: g.id, groupId: g.id, personId: pid });
    }
    return g;
  };

  const methods: PaymentMethod[] = ["GCash", "GCash", "Bank transfer", "Cash"];
  /** Approve whole periods, as Approve Payment does. */
  const pay = (g: Group, pid: ID, periods: number[], date: ISODate) => {
    const cs = d.contributions.filter((c) => c.groupId === g.id && c.payerId === pid && periods.includes(c.period));
    if (!cs.length) return;
    const amount = cs.reduce((a, c) => a + c.amountDue, 0);
    const method = methods[n % methods.length];
    const p: Payment = {
      id: id("PAY"),
      kind: "contribution",
      personId: pid,
      allocations: cs.map((c) => ({ contributionId: c.id, amount: c.amountDue })),
      amount,
      dateReceived: date,
      method,
      reference: method === "GCash" ? `GC${String(1000000 + n * 7919).slice(-7)}` : undefined,
      recordedBy: ADMIN,
      recordedAt: at(date, 18),
    };
    d.payments.push(p);
    ledger({ date, category: "Contribution", direction: "in", amount, personId: pid, groupId: g.id, slotId: cs[0].slotId, description: `${g.name} · period ${periods.join(", ")}`, sourceType: "payment", sourceId: p.id });
    log(date, "Payments", "record", "Payment", `Approved ${formatPeso(amount)} from ${nameOf(pid)} (${cs.length} period${cs.length > 1 ? "s" : ""}, ${method})`, {
      entityId: p.id,
      personId: pid,
      groupId: g.id,
      amount,
    });
  };

  /** Every member pays each period on its due date up to `until`, except the listed misses. */
  const payAllDue = (g: Group, until: ISODate, skip: Record<ID, number[]> = {}) => {
    const due = calcGroup(g).dueDates;
    for (const s of d.slots.filter((x) => x.groupId === g.id)) {
      due.forEach((date, i) => {
        if (date > until || skip[s.holderId!]?.includes(i + 1)) return;
        pay(g, s.holderId!, [i + 1], date);
      });
    }
  };

  const release = (g: Group, position: number, date: ISODate) => {
    const s = d.slots.find((x) => x.groupId === g.id && x.position === position)!;
    const po = d.payouts.find((x) => x.slotId === s.id)!;
    po.release = { date, amount: po.scheduledAmount, method: "GCash", reference: `GC${String(2000000 + n * 104729).slice(-7)}`, recipientId: s.holderId!, deductedArrears: 0, recordedBy: ADMIN, recordedAt: at(date, 15) };
    ledger({ date, category: "Payout", direction: "out", amount: po.scheduledAmount, personId: s.holderId, groupId: g.id, slotId: s.id, description: `${g.name} · position ${position} payout`, sourceType: "payout", sourceId: po.id });
    log(date, "Payouts", "release", "Payout", `Released ${formatPeso(po.scheduledAmount)} to ${nameOf(s.holderId!)} for ${g.name} · position ${position}`, {
      entityId: po.id,
      personId: s.holderId!,
      groupId: g.id,
      amount: po.scheduledAmount,
    });
  };

  // Group A: ₱1,000 weekly, 10 members, started 5 weeks ago (Active)
  const gA = group(
    "Group A",
    1000,
    "weekly",
    addDays(today, -35),
    [P.ana, P.jose, P.liza, P.carlo, P.grace, P.mark, P.joy, P.maria, P.paolo, P.rina],
    addDays(today, -42),
    "Weekly paluwagan, payout every week."
  );
  // Carlo missed week 5 and Joy missed weeks 4 and 5: they show as Overdue
  payAllDue(gA, addDays(today, -1), { [P.carlo]: [5], [P.joy]: [4, 5] });
  // Maria paid week 6 ahead of time
  pay(gA, P.maria, [6], addDays(today, -4));
  release(gA, 1, addDays(today, -35));
  release(gA, 2, addDays(today, -28));
  release(gA, 3, addDays(today, -21));
  release(gA, 4, addDays(today, -14));
  // position 5 (Grace, due 7 days ago) is not released yet: Delayed

  // Monthly Savers: ₱2,000 monthly, 6 members, started 3 months ago (Active)
  const mStart = addPeriods(today, "monthly", -3);
  const gM = group("Monthly Savers", 2000, "monthly", mStart, [P.elena, P.ramon, P.nina, P.teresa, P.dennis, P.kris], addDays(mStart, -10));
  payAllDue(gM, addDays(today, -1), { [P.dennis]: [3] });
  release(gM, 1, mStart);
  release(gM, 2, addPeriods(mStart, "monthly", 1));
  release(gM, 3, addPeriods(mStart, "monthly", 2));

  // Holiday Circle: ₱500 weekly, starts in 10 days (Open, still taking members)
  group("Holiday Circle", 500, "weekly", addDays(today, 10), [P.lorna, P.alma, P.vic, P.liza], addDays(today, -3));

  // Summer Circle 2026: ₱1,500 weekly, finished, then archived
  const gS = group("Summer Circle 2026", 1500, "weekly", addDays(today, -210), [P.kris, P.alma, P.elena, P.ramon], addDays(today, -220));
  payAllDue(gS, today);
  for (let pos = 1; pos <= 4; pos++) release(gS, pos, addPeriods(gS.startDate, "weekly", pos - 1));
  gS.archived = { at: at(addDays(today, -170), 16) };
  log(addDays(today, -170), "Paluwagan Groups", "archive", "Group", `Archived ${gS.name}`, { entityId: gS.id, groupId: gS.id });

  /* ------------------------------------------------------ Benta Slot --- */
  const slotAt = (g: Group, position: number) => d.slots.find((x) => x.groupId === g.id && x.position === position)!;

  // Transferred: Maria sold her Group A position 8 to Ben; seller proceeds already paid
  {
    const s = slotAt(gA, 8);
    const price = peso(8000);
    const listed = addDays(today, -6);
    const reserved = addDays(today, -5);
    const transferred = addDays(today, -3);
    const sellerPaidOn = addDays(today, -2);
    const saleId = id("SALE");
    const bp: Payment = { id: id("PAY"), kind: "slot_purchase", personId: P.ben, allocations: [], saleId, amount: price, dateReceived: transferred, method: "GCash", reference: "GC7741203", recordedBy: ADMIN, recordedAt: at(transferred, 14) };
    d.payments.push(bp);
    d.sales.push({
      id: saleId,
      slotId: s.id,
      sellerId: P.maria,
      buyerId: P.ben,
      price,
      status: "Transferred",
      listedAt: listed,
      reservedAt: reserved,
      transferredAt: transferred,
      buyerPaymentId: bp.id,
      sellerPaid: { date: sellerPaidOn, method: "GCash", reference: "GC7741388", at: at(sellerPaidOn, 13) },
    });
    s.holderId = P.ben;
    // The seller (Maria) keeps paying the contributions; Ben only receives the payout.
    ledger({ date: transferred, category: "Slot purchase", direction: "in", amount: price, personId: P.ben, groupId: gA.id, slotId: s.id, description: "Benta Slot purchase · Group A position 8", sourceType: "sale", sourceId: saleId });
    ledger({ date: sellerPaidOn, category: "Seller proceeds", direction: "out", amount: price, personId: P.maria, groupId: gA.id, slotId: s.id, description: "Seller proceeds · Group A position 8", sourceType: "sale", sourceId: saleId });
    log(listed, "Benta Slot", "list", "Slot sale", `Listed Group A position 8 for ${formatPeso(price)}`, { entityId: saleId, personId: P.maria, groupId: gA.id, amount: price });
    log(reserved, "Buyers", "reserve", "Slot sale", "Reserved Group A position 8 for Ben Cruz", { entityId: saleId, personId: P.ben, groupId: gA.id, amount: price });
    log(transferred, "Benta Slot", "transfer", "Slot sale", `Recorded Ben Cruz's ${formatPeso(price)} and transferred Group A position 8 from Maria Santos`, { entityId: saleId, personId: P.ben, groupId: gA.id, amount: price });
    log(sellerPaidOn, "Benta Slot", "seller_paid", "Slot sale", `Paid Maria Santos ${formatPeso(price)} seller proceeds`, { entityId: saleId, personId: P.maria, groupId: gA.id, amount: price });
  }
  // Reserved: Paolo's Group A position 9, buyer Lorna has not paid yet
  {
    const s = slotAt(gA, 9);
    const price = peso(8500);
    const saleId = id("SALE");
    d.sales.push({ id: saleId, slotId: s.id, sellerId: P.paolo, buyerId: P.lorna, price, status: "Reserved", listedAt: addDays(today, -4), reservedAt: addDays(today, -1) });
    log(addDays(today, -4), "Benta Slot", "list", "Slot sale", `Listed Group A position 9 for ${formatPeso(price)}`, { entityId: saleId, personId: P.paolo, groupId: gA.id, amount: price });
    log(addDays(today, -1), "Buyers", "reserve", "Slot sale", "Reserved Group A position 9 for Lorna Diaz", { entityId: saleId, personId: P.lorna, groupId: gA.id, amount: price });
  }
  // Available: Kris's Monthly Savers position 6, listed with no buyer yet
  {
    const s = slotAt(gM, 6);
    const price = peso(10000);
    const saleId = id("SALE");
    d.sales.push({ id: saleId, slotId: s.id, sellerId: s.holderId!, buyerId: null, price, status: "Available", listedAt: addDays(today, -2) });
    log(addDays(today, -2), "Benta Slot", "list", "Slot sale", `Listed Monthly Savers position 6 for ${formatPeso(price)}`, { entityId: saleId, personId: s.holderId!, groupId: gM.id, amount: price });
  }

  /* -------------------------------------------------------- settings --- */
  log(addDays(today, -20), "Settings", "settings", "Settings", "Updated Admin profile");

  d.audit.sort((a, b) => b.at.localeCompare(a.at));
  d.ledger.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  d.payments.sort((a, b) => b.recordedAt.localeCompare(a.recordedAt));
  return d;
}
