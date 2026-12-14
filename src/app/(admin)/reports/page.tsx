"use client";

import { Download, Printer } from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useMemo, useState } from "react";
import { Badge, Button, Card, CardHeader, EmptyState, Input, PageHeader, Pagination, Select, StatusBadge, Table, Tabs, Td, Th, Tr } from "@/components/ui/primitives";
import { PageSkeleton } from "@/components/ui/skeleton";
import { remainingOn } from "@/lib/domain";
import { addDays, cn, daysBetween, formatDate, formatPeso } from "@/lib/format";
import { CATEGORIES, centsPlain, downloadCSV, inRange, totalsByCategory } from "@/lib/ledger";
import { useData } from "@/lib/store";
import { usePaged } from "@/lib/use-list";

type Tab = "collections" | "unpaid" | "payouts" | "benta" | "cash" | "groups" | "ledger";

const TABS: { value: Tab; label: string }[] = [
  { value: "collections", label: "Collections" },
  { value: "unpaid", label: "Unpaid & overdue" },
  { value: "payouts", label: "Payouts" },
  { value: "benta", label: "Benta Slot" },
  { value: "cash", label: "Cash position" },
  { value: "groups", label: "Group summary" },
  { value: "ledger", label: "Ledger" },
];

export default function ReportsPage() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <Reports />
    </Suspense>
  );
}

function Reports() {
  const data = useData();
  const router = useRouter();
  const params = useSearchParams();
  const tab = (params.get("tab") as Tab) || "collections";
  const setTab = (t: Tab) => router.replace(`/reports?tab=${t}`, { scroll: false });
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [group, setGroup] = useState("all");
  const [person, setPerson] = useState("all");
  const [category, setCategory] = useState("all");

  const r = useMemo(() => {
    if (!data) return null;
    const { db, idx, today } = data;
    const g = (gid: string | null) => group === "all" || gid === group;
    const pOk = (pid: string | null) => person === "all" || pid === person;
    const dOk = (d: string) => inRange({ date: d }, from || undefined, to || undefined);

    // Collections: expected vs collected per group and period (due up to today or `to`)
    const until = to || today;
    const coll = new Map<string, { groupId: string; period: number; due: string; expected: number; collected: number }>();
    for (const c of db.contributions) {
      if (!g(c.groupId) || !pOk(c.payerId) || c.dueDate > until || (from && c.dueDate < from)) continue;
      const k = `${c.groupId}:${c.period}`;
      const e = coll.get(k) ?? { groupId: c.groupId, period: c.period, due: c.dueDate, expected: 0, collected: 0 };
      e.expected += c.amountDue;
      e.collected += Math.min(idx.paid.get(c.id) ?? 0, c.amountDue);
      coll.set(k, e);
    }
    const collections = [...coll.values()].sort((a, b) => b.due.localeCompare(a.due));

    const unpaid = db.contributions
      .filter((c) => c.payerId && idx.cStatus.get(c.id) !== "Paid" && c.dueDate <= until && g(c.groupId) && pOk(c.payerId))
      .sort((a, b) => a.dueDate.localeCompare(b.dueDate));

    const payouts = db.payouts.filter((p) => g(p.groupId) && !idx.group.get(p.groupId)?.archived && pOk(idx.slot.get(p.slotId)!.holderId)).sort((a, b) => a.scheduledDate.localeCompare(b.scheduledDate));

    const ledger = db.ledger
      .filter((e) => g(e.groupId) && pOk(e.personId) && dOk(e.date) && (category === "all" || e.category === category))
      .sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt));

    const cash = totalsByCategory(db.ledger.filter((e) => g(e.groupId) && pOk(e.personId)), from || undefined, to || undefined);

    return { collections, unpaid, payouts, ledger, cash, today };
  }, [data, from, to, group, person, category]);

  const ledgerPaged = usePaged(r?.ledger ?? [], 20, `${from}${to}${group}${person}${category}`);
  const unpaidPaged = usePaged(r?.unpaid ?? [], 20, `${from}${to}${group}${person}`);
  const collPaged = usePaged(r?.collections ?? [], 20, `${from}${to}${group}${person}`);

  if (!data || !r) return <PageSkeleton cards={0} />;
  const { db, idx } = data;
  const today = r.today;

  function exportCurrent() {
    if (!data || !r) return;
    switch (tab) {
      case "collections":
        return downloadCSV("collections.csv", ["Group", "Period", "Due date", "Expected", "Collected", "Shortfall"], r.collections.map((c) => [idx.group.get(c.groupId)!.name, c.period, c.due, centsPlain(c.expected), centsPlain(c.collected), centsPlain(c.expected - c.collected)]));
      case "unpaid":
        return downloadCSV("unpaid-overdue.csv", ["Payer", "Group", "Slot", "Period", "Due date", "Owed", "Status"], r.unpaid.map((c) => [idx.person.get(c.payerId!)!.fullName, idx.group.get(c.groupId)!.name, idx.slot.get(c.slotId)!.position, c.period, c.dueDate, centsPlain(remainingOn(idx, c)), idx.cStatus.get(c.id)!]));
      case "payouts":
        return downloadCSV("payouts.csv", ["Group", "Slot", "Recipient", "Scheduled date", "Scheduled amount", "Status", "Released date", "Released amount"], r.payouts.map((p) => [idx.group.get(p.groupId)!.name, idx.slot.get(p.slotId)!.position, idx.person.get((p.release?.recipientId ?? idx.slot.get(p.slotId)!.holderId) ?? "")?.fullName ?? "", p.scheduledDate, centsPlain(p.scheduledAmount), idx.pStatus.get(p.id)!, p.release?.date ?? "", p.release ? centsPlain(p.release.amount) : ""]));
      case "cash":
        return downloadCSV("cash-position.csv", ["Category", "In", "Out", "Net", "Entries"], r.cash.rows.map((c) => [c.category, centsPlain(c.in), centsPlain(c.out), centsPlain(c.in - c.out), c.count]));
      default:
        return downloadCSV("ledger.csv", ["Entry", "Date", "Category", "Direction", "Amount", "Person", "Group", "Description", "Status"], r.ledger.map((e) => [e.id, e.date, e.category, e.direction, centsPlain(e.amount), idx.person.get(e.personId ?? "")?.fullName ?? "", idx.group.get(e.groupId ?? "")?.name ?? "", e.description, e.voided ? "Voided" : e.reverses ? "Reversal" : "Posted"]));
    }
  }

  return (
    <div>
      <PageHeader
        title="Collections and Financial Reports"
        description="Every report is built from the ledger. Voided entries and their reversals cancel out, and categories are never combined."
        actions={
          <>
            <Button variant="secondary" icon={Printer} onClick={() => window.print()}>
              Print
            </Button>
            {tab !== "benta" && tab !== "groups" && (
              <Button variant="secondary" icon={Download} onClick={exportCurrent}>
                Export CSV
              </Button>
            )}
          </>
        }
      />
      <Card className="overflow-hidden">
        <Tabs className="no-print px-3 sm:px-4" value={tab} onChange={setTab} tabs={TABS} />
        <div className="no-print grid grid-cols-2 gap-2 border-b border-line p-3 sm:flex sm:flex-wrap sm:items-center sm:p-4">
          <Input type="date" value={from} onChange={(e) => setFrom(e.target.value)} aria-label="From date" className="sm:w-40" />
          <Input type="date" value={to} onChange={(e) => setTo(e.target.value)} aria-label="To date" className="sm:w-40" />
          <Select value={group} onChange={(e) => setGroup(e.target.value)} aria-label="Group" className="sm:w-48">
            <option value="all">All groups</option>
            {db.groups.map((g) => (
              <option key={g.id} value={g.id}>
                {g.name}
              </option>
            ))}
          </Select>
          <Select value={person} onChange={(e) => setPerson(e.target.value)} aria-label="Person" className="sm:w-48">
            <option value="all">All people</option>
            {[...db.people].sort((a, b) => a.fullName.localeCompare(b.fullName)).map((p) => (
              <option key={p.id} value={p.id}>
                {p.fullName}
              </option>
            ))}
          </Select>
          {tab === "ledger" && (
            <Select value={category} onChange={(e) => setCategory(e.target.value)} aria-label="Category" className="sm:w-44">
              <option value="all">All categories</option>
              {CATEGORIES.map((c) => (
                <option key={c}>{c}</option>
              ))}
            </Select>
          )}
          {(from || to || group !== "all" || person !== "all" || category !== "all") && (
            <Button variant="ghost" size="sm" onClick={() => { setFrom(""); setTo(""); setGroup("all"); setPerson("all"); setCategory("all"); }}>
              Clear filters
            </Button>
          )}
        </div>
        <div className="hidden px-5 pt-4 text-xs text-muted print:block">
          {db.settings.businessName} · {TABS.find((t) => t.value === tab)!.label} · printed {formatDate(today)}
          {(from || to) && ` · ${from || "start"} to ${to || "today"}`}
        </div>

        {tab === "collections" && (
          <>
            <SummaryRow
              items={[
                ["Expected", r.collections.reduce((a, c) => a + c.expected, 0)],
                ["Collected", r.collections.reduce((a, c) => a + c.collected, 0), "text-emerald-700"],
                ["Shortfall", r.collections.reduce((a, c) => a + c.expected - c.collected, 0), "text-red-600"],
              ]}
            />
            <Table>
              <thead>
                <tr>
                  <Th>Group</Th>
                  <Th align="center">Period</Th>
                  <Th>Due date</Th>
                  <Th align="right">Expected</Th>
                  <Th align="right">Collected</Th>
                  <Th align="right">Shortfall</Th>
                  <Th>Progress</Th>
                </tr>
              </thead>
              <tbody>
                {collPaged.rows.map((c) => {
                  const pct = c.expected ? Math.round((c.collected / c.expected) * 100) : 0;
                  return (
                    <Tr key={`${c.groupId}${c.period}`}>
                      <Td>{idx.group.get(c.groupId)!.name}</Td>
                      <Td align="center" className="num">
                        {c.period}
                      </Td>
                      <Td className="text-[13px]">{formatDate(c.due)}</Td>
                      <Td align="right">{formatPeso(c.expected)}</Td>
                      <Td align="right">{formatPeso(c.collected)}</Td>
                      <Td align="right" className={c.expected - c.collected ? "text-red-600" : ""}>
                        {formatPeso(c.expected - c.collected)}
                      </Td>
                      <Td>
                        <div className="flex items-center gap-2">
                          <div className="h-1.5 w-24 overflow-hidden rounded-full bg-slate-100">
                            <div className={cn("h-full rounded-full", pct === 100 ? "bg-emerald-500" : "bg-amber-400")} style={{ width: `${pct}%` }} />
                          </div>
                          <span className="num text-xs text-muted">{pct}%</span>
                        </div>
                      </Td>
                    </Tr>
                  );
                })}
              </tbody>
            </Table>
            <Pagination {...collPaged} onPage={collPaged.setPage} />
          </>
        )}

        {tab === "unpaid" &&
          (r.unpaid.length === 0 ? (
            <EmptyState icon={Download} title="Nobody owes anything for this range" />
          ) : (
            <>
              <SummaryRow
                items={[
                  ["Unpaid total", r.unpaid.reduce((a, c) => a + remainingOn(idx, c), 0)],
                  ["Overdue total", r.unpaid.filter((c) => idx.cStatus.get(c.id) === "Overdue").reduce((a, c) => a + remainingOn(idx, c), 0), "text-red-600"],
                ]}
              />
              <Table>
                <thead>
                  <tr>
                    <Th>Payer</Th>
                    <Th>Group · position</Th>
                    <Th align="center">Period</Th>
                    <Th>Due date</Th>
                    <Th align="right">Days late</Th>
                    <Th align="right">Owed</Th>
                    <Th>Status</Th>
                  </tr>
                </thead>
                <tbody>
                  {unpaidPaged.rows.map((c) => (
                    <Tr key={c.id}>
                      <Td>
                        <Link href={`/people/${c.payerId}`} className="hover:text-primary-700">
                          {idx.person.get(c.payerId!)!.fullName}
                        </Link>
                      </Td>
                      <Td>
                        {idx.group.get(c.groupId)!.name} · {idx.slot.get(c.slotId)!.position}
                      </Td>
                      <Td align="center" className="num">
                        {c.period}
                      </Td>
                      <Td className="text-[13px]">{formatDate(c.dueDate)}</Td>
                      <Td align="right">{Math.max(0, daysBetween(c.dueDate, today))}</Td>
                      <Td align="right">{formatPeso(remainingOn(idx, c))}</Td>
                      <Td>
                        <StatusBadge status={idx.cStatus.get(c.id)!} />
                      </Td>
                    </Tr>
                  ))}
                </tbody>
              </Table>
              <Pagination {...unpaidPaged} onPage={unpaidPaged.setPage} />
            </>
          ))}

        {tab === "payouts" && (
          <>
            <SummaryRow
              items={[
                ["Scheduled (not released)", r.payouts.filter((p) => !p.release).reduce((a, p) => a + p.scheduledAmount, 0)],
                ["Released", r.payouts.reduce((a, p) => a + (p.release?.amount ?? 0), 0), "text-emerald-700"],
                ["Next 7 days", r.payouts.filter((p) => !p.release && p.scheduledDate >= today && p.scheduledDate <= addDays(today, 7)).reduce((a, p) => a + p.scheduledAmount, 0)],
                ["Next 30 days", r.payouts.filter((p) => !p.release && p.scheduledDate >= today && p.scheduledDate <= addDays(today, 30)).reduce((a, p) => a + p.scheduledAmount, 0)],
              ]}
            />
            <Table>
              <thead>
                <tr>
                  <Th>Group · position</Th>
                  <Th>Recipient</Th>
                  <Th>Scheduled</Th>
                  <Th align="right">Scheduled amount</Th>
                  <Th>Status</Th>
                  <Th align="right">Released</Th>
                </tr>
              </thead>
              <tbody>
                {r.payouts.map((p) => (
                  <Tr key={p.id}>
                    <Td>
                      {idx.group.get(p.groupId)!.name} · {idx.slot.get(p.slotId)!.position}
                    </Td>
                    <Td>{idx.person.get((p.release?.recipientId ?? idx.slot.get(p.slotId)!.holderId) ?? "")?.fullName ?? "—"}</Td>
                    <Td className="text-[13px]">{formatDate(p.scheduledDate)}</Td>
                    <Td align="right">{formatPeso(p.scheduledAmount)}</Td>
                    <Td>
                      <StatusBadge status={idx.pStatus.get(p.id)!} />
                    </Td>
                    <Td align="right">{p.release ? `${formatPeso(p.release.amount)} · ${formatDate(p.release.date)}` : "—"}</Td>
                  </Tr>
                ))}
              </tbody>
            </Table>
          </>
        )}

        {tab === "benta" && <BentaReport from={from} to={to} group={group} person={person} />}

        {tab === "cash" && (
          <>
            <SummaryRow
              items={[
                ["Total in", r.cash.in, "text-emerald-700"],
                ["Total out", r.cash.out, "text-red-600"],
                ["Net movement", r.cash.in - r.cash.out],
              ]}
            />
            <Table>
              <thead>
                <tr>
                  <Th>Category</Th>
                  <Th align="right">In</Th>
                  <Th align="right">Out</Th>
                  <Th align="right">Net</Th>
                  <Th align="right">Entries</Th>
                </tr>
              </thead>
              <tbody>
                {r.cash.rows.map((c) => (
                  <Tr key={c.category}>
                    <Td>{c.category}</Td>
                    <Td align="right" className="text-emerald-700">
                      {formatPeso(c.in)}
                    </Td>
                    <Td align="right" className="text-red-600">
                      {formatPeso(c.out)}
                    </Td>
                    <Td align="right">{formatPeso(c.in - c.out)}</Td>
                    <Td align="right">{c.count}</Td>
                  </Tr>
                ))}
              </tbody>
            </Table>
          </>
        )}

        {tab === "groups" && <GroupSummary group={group} />}

        {tab === "ledger" && (
          <>
            <Table className="min-w-[860px]">
              <thead>
                <tr>
                  <Th>Date</Th>
                  <Th>Category</Th>
                  <Th>Person</Th>
                  <Th>Description</Th>
                  <Th align="right">In</Th>
                  <Th align="right">Out</Th>
                  <Th>Status</Th>
                </tr>
              </thead>
              <tbody>
                {ledgerPaged.rows.map((e) => (
                  <Tr key={e.id} className={cn(e.voided && "text-muted")}>
                    <Td className="text-[13px] whitespace-nowrap">{formatDate(e.date)}</Td>
                    <Td>
                      <Badge tone={e.category === "Adjustment" ? "amber" : e.direction === "in" ? "green" : "gray"}>{e.category}</Badge>
                    </Td>
                    <Td>{idx.person.get(e.personId ?? "")?.fullName ?? "—"}</Td>
                    <Td className={cn("max-w-80 text-[13px]", e.voided && "line-through")}>{e.description}</Td>
                    <Td align="right" className={cn("text-emerald-700", e.voided && "line-through")}>
                      {e.direction === "in" ? formatPeso(e.amount) : ""}
                    </Td>
                    <Td align="right" className={cn("text-red-600", e.voided && "line-through")}>
                      {e.direction === "out" ? formatPeso(e.amount) : ""}
                    </Td>
                    <Td>{e.voided ? <StatusBadge status="Voided" /> : e.reverses ? <Badge tone="amber">Reversal</Badge> : <Badge tone="green">Posted</Badge>}</Td>
                  </Tr>
                ))}
              </tbody>
            </Table>
            <Pagination {...ledgerPaged} onPage={ledgerPaged.setPage} />
          </>
        )}
      </Card>
    </div>
  );
}

function SummaryRow({ items }: { items: [string, number, string?][] }) {
  return (
    <div className="grid grid-cols-2 gap-px border-b border-line bg-line sm:grid-cols-4">
      {items.map(([l, v, cls]) => (
        <div key={l} className="bg-white px-5 py-3">
          <p className="text-xs text-muted">{l}</p>
          <p className={cn("num mt-0.5 text-lg font-medium", cls)}>{formatPeso(v)}</p>
        </div>
      ))}
    </div>
  );
}

function BentaReport({ from, to, group, person }: { from: string; to: string; group: string; person: string }) {
  const data = useData()!;
  const { db, idx } = data;
  const sales = db.sales.filter((s) => {
    const sl = idx.slot.get(s.slotId)!;
    return (group === "all" || sl.groupId === group) && (person === "all" || s.sellerId === person || s.buyerId === person) && inRange({ date: s.transferredAt ?? s.listedAt }, from || undefined, to || undefined);
  });
  const sum = (cat: string) =>
    db.ledger.filter((e) => !e.voided && !e.reverses && e.category === cat && sales.some((s) => s.slotId === e.slotId) && inRange(e, from || undefined, to || undefined)).reduce((a, e) => a + e.amount, 0);
  const buyerContrib = db.ledger
    .filter((e) => !e.voided && !e.reverses && e.category === "Contribution" && sales.some((s) => s.slotId === e.slotId && s.sellerId === e.personId && !!s.transferredAt && e.date >= s.transferredAt && (s.status === "Transferred" || s.status === "Completed")) && inRange(e, from || undefined, to || undefined))
    .reduce((a, e) => a + e.amount, 0);
  const toBuyers = db.payouts.filter((p) => p.release && sales.some((s) => s.slotId === p.slotId && s.buyerId === p.release!.recipientId)).reduce((a, p) => a + p.release!.amount, 0);
  const pending = sales.filter((s) => (s.status === "Transferred" || s.status === "Completed") && !s.sellerPaid).reduce((a, s) => a + s.price, 0);
  return (
    <>
      <SummaryRow
        items={[
          ["Slot purchase payments (in)", sum("Slot purchase"), "text-emerald-700"],
          ["Seller proceeds paid (out)", sum("Seller proceeds"), "text-red-600"],
          ["Seller contributions after sale (in)", buyerContrib, "text-emerald-700"],
          ["Payouts to buyers (out)", toBuyers, "text-red-600"],
        ]}
      />
      <CardHeader title="Sales" description={`Seller proceeds to pay: ${formatPeso(pending)}`} className="border-t-0" />
      <Table>
        <thead>
          <tr>
            <Th>Slot</Th>
            <Th>Seller</Th>
            <Th>Buyer</Th>
            <Th align="right">Price</Th>
            <Th>Seller proceeds</Th>
            <Th>Status</Th>
          </tr>
        </thead>
        <tbody>
          {sales.map((s) => {
            const sl = idx.slot.get(s.slotId)!;
            return (
              <Tr key={s.id}>
                <Td>
                  {idx.group.get(sl.groupId)!.name} · {sl.position}
                </Td>
                <Td>{idx.person.get(s.sellerId)?.fullName}</Td>
                <Td>{idx.person.get(s.buyerId ?? "")?.fullName ?? "—"}</Td>
                <Td align="right">{formatPeso(s.price)}</Td>
                <Td className="text-[13px]">{s.sellerPaid ? `Paid ${formatDate(s.sellerPaid.date)}` : s.status === "Transferred" || s.status === "Completed" ? <Badge tone="amber">Not yet paid</Badge> : "—"}</Td>
                <Td>
                  <StatusBadge status={s.status} />
                </Td>
              </Tr>
            );
          })}
        </tbody>
      </Table>
    </>
  );
}

function GroupSummary({ group }: { group: string }) {
  const data = useData()!;
  const { db, idx } = data;
  const groups = db.groups.filter((g) => group === "all" || g.id === group);
  return (
    <div className="space-y-5 p-4 sm:p-5">
      {groups.map((g) => {
        const slots = db.slots.filter((s) => s.groupId === g.id).sort((a, b) => a.position - b.position);
        return (
          <div key={g.id} className="overflow-hidden rounded-xl border border-line break-inside-avoid">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line bg-slate-50/70 px-4 py-3">
              <p className="font-medium">{g.name}</p>
              <div className="flex items-center gap-2 text-[13px] text-muted">
                {formatPeso(g.contribution)} {g.frequency} · {g.slotCount} slots
                <StatusBadge status={idx.groupStatus.get(g.id)!} />
              </div>
            </div>
            <Table>
              <thead>
                <tr>
                  <Th align="center">Slot</Th>
                  <Th>Holder</Th>
                  <Th align="right">Paid</Th>
                  <Th align="right">Balance</Th>
                  <Th>Payout</Th>
                </tr>
              </thead>
              <tbody>
                {slots.map((s) => {
                  const sum = idx.slotSummary.get(s.id)!;
                  const po = idx.payoutBySlot.get(s.id)!;
                  return (
                    <Tr key={s.id}>
                      <Td align="center" className="num">
                        {s.position}
                      </Td>
                      <Td>{idx.person.get(s.holderId ?? "")?.fullName ?? "—"}</Td>
                      <Td align="right">{formatPeso(sum.paid)}</Td>
                      <Td align="right">{formatPeso(sum.balance)}</Td>
                      <Td>
                        <span className="flex items-center gap-2 text-[13px]">
                          <StatusBadge status={idx.pStatus.get(po.id)!} /> {formatDate(po.scheduledDate)}
                        </span>
                      </Td>
                    </Tr>
                  );
                })}
              </tbody>
            </Table>
          </div>
        );
      })}
    </div>
  );
}
