"use client";

import { ChevronDown, Download, History } from "lucide-react";
import Link from "next/link";
import { useMemo, useState } from "react";
import { Badge, Button, Card, EmptyState, Input, PageHeader, Pagination, SearchInput, Tabs } from "@/components/ui/primitives";
import { PageSkeleton } from "@/components/ui/skeleton";
import { cn, formatDateTime, formatPeso } from "@/lib/format";
import { centsPlain, downloadCSV } from "@/lib/ledger";
import { useData } from "@/lib/store";
import type { ActivityCategory, AuditAction } from "@/lib/types";
import { usePaged } from "@/lib/use-list";

type Filter = "all" | ActivityCategory;
const CATEGORIES: ActivityCategory[] = ["Payments", "Payouts", "Members", "Paluwagan Groups", "Benta Slot", "Buyers", "Settings"];

const tone: Record<ActivityCategory, "green" | "sky" | "violet" | "amber" | "gray"> = {
  Payments: "green",
  Payouts: "sky",
  Members: "gray",
  "Paluwagan Groups": "sky",
  "Benta Slot": "violet",
  Buyers: "violet",
  Settings: "amber",
};

const actionLabel: Partial<Record<AuditAction, string>> = {
  create: "Added",
  edit: "Edited",
  record: "Approved payment",
  void: "Voided",
  release: "Released payout",
  list: "Listed slot",
  reserve: "Reserved for buyer",
  transfer: "Sold and transferred",
  seller_paid: "Paid seller",
  cancel: "Cancelled",
  archive: "Archived",
  reverse: "Reversed transfer",
  settings: "Updated",
};

/** Every admin action, newest first: date and time, category, action, member or group, amount and details. */
export default function ActivityLogPage() {
  const data = useData();
  const [cat, setCat] = useState<Filter>("all");
  const [q, setQ] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [open, setOpen] = useState<string | null>(null);

  const all = useMemo(() => (data ? data.db.audit.filter((a) => a.category).sort((a, b) => b.at.localeCompare(a.at)) : []), [data]);
  const rows = useMemo(() => {
    if (!data) return [];
    const term = q.trim().toLowerCase();
    return all.filter((a) => {
      if (cat !== "all" && a.category !== cat) return false;
      if (from && a.at.slice(0, 10) < from) return false;
      if (to && a.at.slice(0, 10) > to) return false;
      if (term) {
        const names = `${a.personId ? data.idx.person.get(a.personId)?.fullName ?? "" : ""} ${a.groupId ? data.idx.group.get(a.groupId)?.name ?? "" : ""} ${a.summary}`;
        if (!names.toLowerCase().includes(term)) return false;
      }
      return true;
    });
  }, [data, all, cat, q, from, to]);
  const paged = usePaged(rows, 20, `${cat}${q}${from}${to}`);

  if (!data) return <PageSkeleton cards={0} cols={6} />;
  const { idx } = data;
  const count = (c: ActivityCategory) => all.filter((a) => a.category === c).length;
  const who = (a: (typeof rows)[number]) => (a.personId ? idx.person.get(a.personId)?.fullName : undefined);
  const grp = (a: (typeof rows)[number]) => (a.groupId ? idx.group.get(a.groupId)?.name : undefined);

  return (
    <div>
      <PageHeader
        title="Activity Log"
        description="Every action you take, newest first. Entries cannot be edited or deleted."
        actions={
          <Button
            variant="secondary"
            icon={Download}
            onClick={() =>
              downloadCSV(
                "activity-log.csv",
                ["Date and time", "Category", "Action", "Member", "Group", "Amount", "Details", "Admin"],
                rows.map((a) => [a.at, a.category ?? "", actionLabel[a.action] ?? a.action, who(a) ?? "", grp(a) ?? "", a.amount !== undefined ? centsPlain(a.amount) : "", a.summary, a.admin])
              )
            }
          >
            Export CSV
          </Button>
        }
      />

      <Card className="overflow-hidden">
        <Tabs
          className="px-3 sm:px-4"
          value={cat}
          onChange={setCat}
          tabs={[{ value: "all" as Filter, label: "All", count: all.length }, ...CATEGORIES.map((c) => ({ value: c as Filter, label: c, count: count(c) }))]}
        />
        <div className="flex flex-col gap-2 border-b border-line p-3 sm:flex-row sm:flex-wrap sm:items-center sm:p-4">
          <SearchInput value={q} onChange={setQ} placeholder="Search by name" className="sm:w-72" />
          <div className="flex items-center gap-2">
            <Input type="date" value={from} onChange={(e) => setFrom(e.target.value)} aria-label="From date" className="sm:w-40" />
            <span className="text-muted">–</span>
            <Input type="date" value={to} onChange={(e) => setTo(e.target.value)} aria-label="To date" className="sm:w-40" />
          </div>
        </div>

        {rows.length === 0 ? (
          <EmptyState icon={History} title={all.length ? "No activity matches" : "No activity yet"} description={all.length ? "Try another category, date range or name." : "Actions appear here as you add members, create groups, approve payments and more."} />
        ) : (
          <>
            <div className="scroll-thin overflow-x-auto">
              <table className="w-full min-w-[820px] text-sm">
                <thead className="bg-slate-50 text-left text-[11px] tracking-wide text-muted uppercase">
                  <tr>
                    <th className="px-4 py-2.5 font-medium">Date and time</th>
                    <th className="px-3 py-2.5 font-medium">Category</th>
                    <th className="px-3 py-2.5 font-medium">Action</th>
                    <th className="px-3 py-2.5 font-medium">Member or group</th>
                    <th className="px-3 py-2.5 text-right font-medium">Amount</th>
                    <th className="px-4 py-2.5 font-medium">Details</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {paged.rows.map((a) => {
                    const p = who(a);
                    const g = grp(a);
                    const hasDiff = !!(a.before || a.after);
                    return (
                      <tr key={a.id} className="align-top">
                        <td className="px-4 py-3 text-[13px] whitespace-nowrap text-muted">{formatDateTime(a.at)}</td>
                        <td className="px-3 py-3">
                          <Badge tone={tone[a.category!]}>{a.category}</Badge>
                        </td>
                        <td className="px-3 py-3 text-[13px] whitespace-nowrap text-ink">{actionLabel[a.action] ?? a.action}</td>
                        <td className="px-3 py-3 text-[13px]">
                          {p && a.personId && (
                            <Link href={`/people/${a.personId}`} className="block text-ink hover:text-primary-700">
                              {p}
                            </Link>
                          )}
                          {g && a.groupId && (
                            <Link href={`/groups/${a.groupId}`} className={cn("block hover:text-primary-700", p ? "text-xs text-muted" : "text-ink")}>
                              {g}
                            </Link>
                          )}
                          {!p && !g && <span className="text-muted">—</span>}
                        </td>
                        <td className="num px-3 py-3 text-right text-[13px] whitespace-nowrap">{a.amount !== undefined ? formatPeso(a.amount) : <span className="text-muted">—</span>}</td>
                        <td className="px-4 py-3 text-[13px] text-ink">
                          {a.summary}
                          {hasDiff && (
                            <button type="button" onClick={() => setOpen(open === a.id ? null : a.id)} className="mt-1 flex items-center gap-1 text-xs text-primary-700 hover:underline">
                              <ChevronDown className={cn("size-3.5 transition-transform", open === a.id && "rotate-180")} /> {open === a.id ? "Hide" : "Show"} before and after
                            </button>
                          )}
                          {open === a.id && hasDiff && (
                            <div className="mt-2 grid animate-fade-in gap-2 text-xs sm:grid-cols-2">
                              {a.before && <pre className="overflow-x-auto rounded-md bg-red-50/60 p-2 whitespace-pre-wrap text-red-900">{JSON.stringify(a.before, null, 1)}</pre>}
                              {a.after && <pre className="overflow-x-auto rounded-md bg-emerald-50/60 p-2 whitespace-pre-wrap text-emerald-900">{JSON.stringify(a.after, null, 1)}</pre>}
                            </div>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <Pagination {...paged} onPage={paged.setPage} />
          </>
        )}
      </Card>
    </div>
  );
}
