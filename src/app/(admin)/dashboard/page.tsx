"use client";

import { AlertTriangle, ArrowDownLeft, ArrowLeftRight, BadgeCheck, CalendarDays, Clock, Plus, Send, ShoppingBag, Tag, UserCheck, UserPlus, Users, UsersRound } from "lucide-react";
import { useMemo, useState } from "react";
import { useFlows } from "@/components/flows/flows-provider";
import { Badge, Button, Select, StatCard } from "@/components/ui/primitives";
import { DashboardSkeleton } from "@/components/ui/skeleton";
import { remainingOn } from "@/lib/domain";
import { addDays, formatDate, formatPeso } from "@/lib/format";
import { useData } from "@/lib/store";

type Period = "month" | "30d" | "year" | "all";

export default function DashboardPage() {
  const data = useData();
  const flows = useFlows();
  const [period, setPeriod] = useState<Period>("month");

  const view = useMemo(() => {
    if (!data) return null;
    const { db, idx, today } = data;
    const from =
      period === "month" ? today.slice(0, 8) + "01" : period === "30d" ? addDays(today, -29) : period === "year" ? today.slice(0, 5) + "01-01" : undefined;

    const people = db.people.filter((p) => p.active);
    const members = people.filter((p) => idx.personSummary.get(p.id)!.isMember).length;
    const buyers = people.filter((p) => idx.personSummary.get(p.id)!.isBuyer).length;

    const gCount = { Open: 0, Full: 0, Active: 0, Completed: 0 };
    for (const g of db.groups) if (!g.archived) gCount[idx.groupStatus.get(g.id)!]++;

    // collected vs expected for contributions DUE in the period
    let expected = 0,
      collected = 0;
    for (const c of db.contributions) {
      if ((from && c.dueDate < from) || c.dueDate > today) continue;
      expected += c.amountDue;
      collected += Math.min(idx.paid.get(c.id) ?? 0, c.amountDue);
    }

    const overdue = db.contributions.filter((c) => idx.cStatus.get(c.id) === "Overdue");

    const sale = { Available: 0, Reserved: 0, Transferred: 0, pending: 0 };
    for (const s of db.sales) {
      if (s.status === "Available" || s.status === "Reserved" || s.status === "Transferred") sale[s.status]++;
      if ((s.status === "Transferred" || s.status === "Completed") && !s.sellerPaid) sale.pending++;
    }

    // ---- the client's ten summary figures ----
    const inPeriod = (d: string) => (!from || d >= from) && d <= today;
    const okPayments = db.payments.filter((x) => !x.voided);
    const registered = people.filter((p) => { const ps = idx.personSummary.get(p.id)!; return ps.isMember || !ps.isBuyer; }).length;
    const activeMembers = new Set(
      db.slots.filter((sl) => sl.holderId && !idx.group.get(sl.groupId)?.archived && ["Open", "Full", "Active"].includes(idx.groupStatus.get(sl.groupId)!)).map((sl) => sl.holderId!)
    ).size;
    const contribPay = okPayments.filter((x) => x.kind === "contribution" && inPeriod(x.dateReceived));
    const allPay = okPayments.filter((x) => inPeriod(x.dateReceived));
    let unpaidNow = 0, unpaidNowN = 0, unpaidLater = 0;
    for (const c of db.contributions) {
      if (idx.cStatus.get(c.id) !== "Unpaid" || idx.group.get(c.groupId)?.archived) continue;
      const r = remainingOn(idx, c);
      if (c.dueDate <= today) { unpaidNow += r; unpaidNowN++; } else unpaidLater += r;
    }
    const buyerIds = new Set(db.sales.filter((x) => x.buyerId && ["Reserved", "Transferred", "Completed"].includes(x.status)).map((x) => x.buyerId!));
    const occupied = db.sales.filter((x) => x.status === "Reserved" || x.status === "Transferred" || x.status === "Completed").length;
    const stats = {
      registered,
      activeMembers,
      collections: { amt: contribPay.reduce((a, x) => a + x.amount, 0), n: contribPay.length },
      received: { amt: allPay.reduce((a, x) => a + x.amount, 0), n: allPay.length },
      unpaid: { amt: unpaidNow, n: unpaidNowN, later: unpaidLater },
      buyers: buyerIds.size,
      available: sale.Available,
      occupied,
    };


    return {
      people: people.length,
      members,
      buyers,
      gCount,
      expected,
      collected,
      overdue: { n: overdue.length, amt: overdue.reduce((s, c) => s + remainingOn(idx, c), 0) },
      sale,
      stats,
    };
  }, [data, period]);

  if (!data || !view) return <DashboardSkeleton />;
  const { today, db } = data;
  const periodLabel = { month: "This month", "30d": "Last 30 days", year: "This year", all: "All time" }[period];
  const pct = view.expected ? Math.round((view.collected / view.expected) * 100) : 0;

  return (
    <div>
      <div className="mb-5 flex flex-col gap-3 sm:mb-6 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-xl font-medium tracking-tight text-ink sm:text-2xl">Good day, {db.settings.adminName}</h1>
          <p className="mt-1 text-sm text-muted">
            {formatDate(today)}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <CalendarDays className="size-4 text-muted" />
          <Select value={period} onChange={(e) => setPeriod(e.target.value as Period)} className="h-9 w-40" aria-label="Period">
            <option value="month">This month</option>
            <option value="30d">Last 30 days</option>
            <option value="year">This year</option>
            <option value="all">All time</option>
          </Select>
        </div>
      </div>

      {/* Quick actions */}
      <div className="scroll-thin -mx-3 mb-5 flex gap-2 overflow-x-auto px-3 pb-1 sm:mx-0 sm:flex-wrap sm:px-0">
        <Button icon={UserPlus} onClick={() => flows.addPerson()}>
          Add Member
        </Button>
        <Button variant="secondary" icon={Plus} onClick={() => flows.newGroup()}>
          Create Paluwagan Group
        </Button>
        <Button variant="secondary" icon={Send} onClick={() => flows.releasePayout()}>
          Release Payout
        </Button>
        <Button variant="secondary" icon={Tag} onClick={() => flows.sellSlot()}>
          Sell a Slot
        </Button>
      </div>

      {/* Summary cards (client's ten figures) */}
      <div className="grid grid-cols-1 gap-3 min-[460px]:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-5">
        <StatCard label="Total Registered Members" icon={Users} href="/people" value={view.stats.registered} sub={`${view.members} in at least one group`} />
        <StatCard label="Total Active Paluwagan Members" icon={UserCheck} tone="green" href="/people" value={view.stats.activeMembers} />
        <StatCard
          label="Total Paluwagan Groups"
          icon={UsersRound}
          tone="violet"
          href="/groups"
          value={view.gCount.Active + view.gCount.Open + view.gCount.Full + view.gCount.Completed}
          sub={`${view.gCount.Open} open · ${view.gCount.Active} active · ${view.gCount.Completed} completed`}
        />
        <StatCard
          label="Total Paluwagan Collections"
          icon={ArrowDownLeft}
          tone="green"
          href="/reports?tab=collections"
          value={formatPeso(view.stats.collections.amt)}
          sub={
            <div>
              <span>{periodLabel} · {pct}% of {formatPeso(view.expected)} due</span>
              <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-slate-100">
                <div className="h-full rounded-full bg-emerald-500 transition-[width] duration-700 ease-out" style={{ width: `${pct}%` }} />
              </div>
            </div>
          }
        />
        <StatCard label="Total Payments Received" icon={BadgeCheck} tone="sky" href="/payment-history" value={view.stats.received.n} sub={`${formatPeso(view.stats.received.amt)} approved · ${periodLabel.toLowerCase()}`} />
        <StatCard
          label="Total Unpaid Contributions"
          icon={Clock}
          tone="amber"
          href="/payments?tab=due"
          value={formatPeso(view.stats.unpaid.amt)}
          sub={`${view.stats.unpaid.n} due now · ${formatPeso(view.stats.unpaid.later)} for later periods`}
        />
        <StatCard
          label="Total Overdue Contributions"
          icon={AlertTriangle}
          tone="red"
          href="/payments?tab=overdue"
          value={formatPeso(view.overdue.amt)}
          sub={`${view.overdue.n} overdue contribution(s)`}
          flag={view.overdue.n ? <Badge tone="red" dot>Needs follow-up</Badge> : <Badge tone="green" dot>All caught up</Badge>}
        />
        <StatCard label="Total Benta Slot Buyers" icon={ShoppingBag} tone="violet" href="/buyers" value={view.stats.buyers} />
        <StatCard label="Total Available Benta Slots" icon={Tag} tone="sky" href="/benta-slot" value={view.stats.available} />
        <StatCard
          label="Total Occupied Benta Slots"
          icon={ArrowLeftRight}
          tone="gray"
          href="/benta-slot"
          value={view.stats.occupied}
          sub={`${view.sale.Reserved} reserved · ${view.sale.Transferred} transferred`}
          flag={view.sale.pending ? <Badge tone="amber" dot>{view.sale.pending} seller proceeds to pay</Badge> : undefined}
        />
      </div>
    </div>
  );
}
