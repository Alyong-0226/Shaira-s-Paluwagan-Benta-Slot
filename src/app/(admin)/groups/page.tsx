"use client";

import { CalendarDays, Plus, UsersRound } from "lucide-react";
import Link from "next/link";
import { useMemo, useState } from "react";
import { useFlows } from "@/components/flows/flows-provider";
import { Badge, Button, Card, EmptyState, PageHeader, SearchInput, StatusBadge, Tabs } from "@/components/ui/primitives";
import { Sk, StatCardSkeleton } from "@/components/ui/skeleton";
import { calcGroup } from "@/lib/domain";
import { formatDate, formatPeso } from "@/lib/format";
import { useData } from "@/lib/store";
import { SectionTabs } from "@/components/layout/section-tabs";
import type { GroupStoredStatus } from "@/lib/types";

type Filter = "all" | GroupStoredStatus;

export default function GroupsPage() {
  const data = useData();
  const flows = useFlows();
  const [filter, setFilter] = useState<Filter>("all");
  const [q, setQ] = useState("");

  const rows = useMemo(() => {
    if (!data) return [];
    const { db, idx, today } = data;
    return db.groups
      .filter((g) => !g.archived)
      .map((g) => {
        const payouts = db.payouts.filter((p) => p.groupId === g.id);
        const cs = db.contributions.filter((c) => c.groupId === g.id && c.dueDate <= today);
        const expected = cs.reduce((a, c) => a + c.amountDue, 0);
        const collected = cs.reduce((a, c) => a + Math.min(idx.paid.get(c.id) ?? 0, c.amountDue), 0);
        const overdue = cs.filter((c) => idx.cStatus.get(c.id) === "Overdue").length;
        const nextPayout = payouts.filter((p) => !p.release).sort((a, b) => a.scheduledDate.localeCompare(b.scheduledDate))[0];
        return {
          g,
          st: idx.groupStatus.get(g.id)!,
          calc: calcGroup(g),
          released: payouts.filter((p) => p.release).length,
          expected,
          collected,
          overdue,
          nextPayout,
        };
      })
      .filter((r) => (filter === "all" || r.st === filter) && (!q.trim() || r.g.name.toLowerCase().includes(q.trim().toLowerCase())));
  }, [data, filter, q]);

  if (!data)
    return (
      <div>
        <Sk className="mb-2 h-7 w-52" />
        <Sk className="mb-6 h-4 w-80" />
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {Array.from({ length: 6 }).map((_, i) => (
            <StatCardSkeleton key={i} />
          ))}
        </div>
      </div>
    );

  const live = data.db.groups.filter((g) => !g.archived);
  const counts = (s: GroupStoredStatus) => live.filter((g) => data.idx.groupStatus.get(g.id) === s).length;

  return (
    <div>
      <PageHeader
        title="Paluwagan Management"
        actions={
          <>
          <Button icon={Plus} onClick={() => flows.newGroup()}>
            Create Paluwagan Group
          </Button>
          </>
        }
      />
      <SectionTabs section="groups" />
      <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <Tabs
          value={filter}
          onChange={setFilter}
          tabs={[
            { value: "all", label: "All", count: live.length },
            { value: "Open", label: "Open", count: counts("Open") },
            { value: "Active", label: "Active", count: counts("Active") },
            { value: "Completed", label: "Completed", count: counts("Completed") },
          ]}
        />
        <SearchInput value={q} onChange={setQ} placeholder="Search by name" className="sm:w-64" />
      </div>

      {rows.length === 0 ? (
        <Card>
          <EmptyState icon={UsersRound} title="No groups here" action={<Button icon={Plus} onClick={() => flows.newGroup()}>Create Paluwagan Group</Button>} />
        </Card>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {rows.map((r) => {
            const pct = r.expected ? Math.round((r.collected / r.expected) * 100) : 0;
            return (
              <Link key={r.g.id} href={`/groups/${r.g.id}`} className="group block rounded-xl focus-visible:ring-2 focus-visible:ring-primary focus-visible:outline-none">
                <Card className="flex h-full flex-col p-5 transition duration-150 group-hover:border-slate-300 group-hover:shadow-md">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="truncate font-medium text-ink">{r.g.name}</p>
                      <p className="num mt-0.5 text-[13px] text-muted">
                        {formatPeso(r.g.contribution)} {r.g.frequency}
                      </p>
                    </div>
                    <StatusBadge status={r.st} />
                  </div>
                  <dl className="mt-4 grid grid-cols-2 gap-3 text-[13px]">
                    <div>
                      <dt className="text-muted">Payout amount</dt>
                      <dd className="num font-medium">{formatPeso(r.calc.payoutPerSlot)}</dd>
                    </div>
                    <div>
                      <dt className="text-muted">Members</dt>
                      <dd className="num font-medium">Members: {r.g.slotCount}</dd>
                    </div>
                    <div>
                      <dt className="text-muted">Payouts released</dt>
                      <dd className="num font-medium">
                        {r.released} / {r.g.slotCount}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-muted">Runs</dt>
                      <dd className="font-medium">
                        {formatDate(r.g.startDate).replace(/, \d{4}$/, "")} – {formatDate(r.calc.endDate)}
                      </dd>
                    </div>
                  </dl>
                  <div className="mt-4">
                    <div className="mb-1 flex justify-between text-xs text-muted">
                      <span>Collected to date</span>
                      <span className="num">{r.expected ? `${pct}%` : "Not started"}</span>
                    </div>
                    <div className="h-1.5 overflow-hidden rounded-full bg-slate-100">
                      <div className="h-full rounded-full bg-primary transition-[width] duration-700 ease-out" style={{ width: `${pct}%` }} />
                    </div>
                  </div>
                  <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-line pt-3 text-xs text-muted">
                    {r.nextPayout && (
                      <span className="flex items-center gap-1">
                        <CalendarDays className="size-3.5" /> Next payout {formatDate(r.nextPayout.scheduledDate)}
                      </span>
                    )}
                    {r.overdue > 0 && <Badge tone="red" className="ml-auto">{r.overdue} overdue</Badge>}
                  </div>
                </Card>
              </Link>
            );
          })}
        </div>
      )}
    </div>
  );
}
