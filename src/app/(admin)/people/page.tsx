"use client";

import { AlertTriangle, ChevronRight, Download, UserPlus, Users } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { useFlows } from "@/components/flows/flows-provider";
import { Avatar, Badge, Button, Card, Checkbox, EmptyState, PageHeader, Pagination, SearchInput, Select, StatusBadge, Table, Td, Th, Tr } from "@/components/ui/primitives";
import { PageSkeleton } from "@/components/ui/skeleton";
import { SortTh } from "@/components/ui/sort-th";
import { formatDate, formatPeso } from "@/lib/format";
import { centsPlain, downloadCSV } from "@/lib/ledger";
import { useData } from "@/lib/store";
import { usePaged, useSort } from "@/lib/use-list";

type SortKey = "name" | "paid" | "balance" | "next";

export default function PeoplePage() {
  const data = useData();
  const flows = useFlows();
  const router = useRouter();
  const [q, setQ] = useState("");
  const [group, setGroup] = useState("all");
  const [status, setStatus] = useState("active");
  const [overdueOnly, setOverdueOnly] = useState(false);
  const { sort, toggle } = useSort<SortKey>("name");

  const peopleRows = useMemo(() => {
    if (!data) return [];
    const { db, idx } = data;
    const term = q.trim().toLowerCase();
    const rows = db.people
      .map((p) => ({ p, s: idx.personSummary.get(p.id)! }))
      .filter(({ p, s }) => {
        if (term && !p.fullName.toLowerCase().includes(term)) return false;
        if (status !== "all" && (status === "active") !== p.active) return false;
        if (overdueOnly && s.overdueCount === 0) return false;
        if (group !== "all" && !db.slots.some((sl) => sl.groupId === group && (sl.holderId === p.id || sl.originalMemberId === p.id))) return false;
        return true;
      });
    const dir = sort.dir === "asc" ? 1 : -1;
    rows.sort((a, b) => {
      switch (sort.key) {
        case "paid":
          return (a.s.paid - b.s.paid) * dir;
        case "balance":
          return (a.s.balance - b.s.balance) * dir;
        case "next":
          return ((a.s.nextDue ?? "9999") < (b.s.nextDue ?? "9999") ? -1 : 1) * dir;
        default:
          return a.p.fullName.localeCompare(b.p.fullName) * dir;
      }
    });
    return rows;
  }, [data, q, group, status, overdueOnly, sort]);


  const key = `${q}${group}${status}${overdueOnly}${sort.key}${sort.dir}`;
  const pp = usePaged(peopleRows, 12, key);

  if (!data) return <PageSkeleton cards={0} cols={7} />;
  const { db } = data;

  function exportCsv() {
    downloadCSV("people.csv", ["Name", "Contact", "Messenger", "Tags", "Status", "Paid", "Balance", "Overdue periods", "Next due"], peopleRows.map(({ p, s }) => [p.fullName, p.contactNumber, p.messengerName, [s.isMember && "Member", s.isBuyer && "Buyer"].filter(Boolean).join(" + "), p.active ? "Active" : "Inactive", centsPlain(s.paid), centsPlain(s.balance), s.overdueCount, s.nextDue ?? ""]));

  }

  return (
    <div>
      <PageHeader
        title="Member Management"
        description="Members and buyers in one list. A person can be a member in several groups and a buyer at the same time."
        actions={
          <>
            <Button variant="secondary" icon={Download} onClick={exportCsv}>
              Export CSV
            </Button>
            <Button icon={UserPlus} onClick={() => flows.addPerson((id) => router.push(`/people/${id}`))}>
              Add Member
            </Button>
          </>
        }
      />
      <Card className="overflow-hidden">
        <div className="flex flex-col gap-3 border-b border-line p-3 sm:p-4 lg:flex-row lg:items-center">
          <SearchInput value={q} onChange={setQ} placeholder="Search by name" className="lg:w-80" />
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:flex">
            <Select value={group} onChange={(e) => setGroup(e.target.value)} aria-label="Filter by group" className="lg:w-48">
              <option value="all">All groups</option>
              {db.groups.map((g) => (
                <option key={g.id} value={g.id}>
                  {g.name}
                </option>
              ))}
            </Select>
            <Select value={status} onChange={(e) => setStatus(e.target.value)} aria-label="Filter by status" className="lg:w-32">
              <option value="active">Active</option>
              <option value="inactive">Inactive</option>
              <option value="all">All</option>
            </Select>
          </div>
          <Checkbox label="Overdue only" checked={overdueOnly} onChange={(e) => setOverdueOnly(e.target.checked)} className="lg:ml-auto" />
        </div>

        {pp.total === 0 ? (
            <EmptyState icon={Users} title="No people match" description="Try a different search or filter." />
          ) : (
            <>
              {/* Mobile cards */}
              <ul className="divide-y divide-line md:hidden">
                {pp.rows.map(({ p, s }) => (
                  <li key={p.id}>
                    <Link href={`/people/${p.id}`} className="flex items-center gap-3 px-4 py-3 active:bg-slate-50">
                      <Avatar name={p.fullName} />
                      <div className="min-w-0 flex-1">
                        <p className="flex items-center gap-1.5 truncate text-sm text-ink">
                          {p.fullName}
                          {s.incomplete && <AlertTriangle className="size-3.5 text-amber-500" aria-label="Incomplete record" />}
                        </p>
                        <p className="num text-xs text-muted">
                          Balance {formatPeso(s.balance)} · next {formatDate(s.nextDue)}
                        </p>
                        <div className="mt-1 flex flex-wrap gap-1">
                          {s.isMember && <Badge tone="sky">Member</Badge>}
                          {s.isBuyer && <Badge tone="violet">Buyer</Badge>}
                          {s.overdueCount > 0 && <Badge tone="red">{s.overdueCount} overdue</Badge>}
                        </div>
                      </div>
                      <ChevronRight className="size-4 text-muted" />
                    </Link>
                  </li>
                ))}
              </ul>
              <div className="hidden md:block">
                <Table>
                  <thead>
                    <tr>
                      <SortTh k="name" sort={sort} onSort={toggle}>
                        Name
                      </SortTh>
                      <Th>Tags</Th>
                      <Th>Slots held</Th>
                      <SortTh k="paid" sort={sort} onSort={toggle} align="right">
                        Paid
                      </SortTh>
                      <SortTh k="balance" sort={sort} onSort={toggle} align="right">
                        Balance
                      </SortTh>
                      <SortTh k="next" sort={sort} onSort={toggle}>
                        Next due
                      </SortTh>
                      <Th>Status</Th>
                    </tr>
                  </thead>
                  <tbody>
                    {pp.rows.map(({ p, s }) => (
                      <Tr key={p.id} onClick={() => router.push(`/people/${p.id}`)}>
                        <Td>
                          <div className="flex items-center gap-2.5">
                            <Avatar name={p.fullName} size="sm" />
                            <div className="min-w-0">
                              <Link href={`/people/${p.id}`} className="flex items-center gap-1.5 text-ink hover:text-primary-700" onClick={(e) => e.stopPropagation()}>
                                {p.fullName}
                                {s.incomplete && <AlertTriangle className="size-3.5 text-amber-500" aria-label="Incomplete record" />}
                              </Link>
                              <p className="text-xs text-muted">{p.contactNumber || <span className="text-amber-600">No contact number</span>}</p>
                            </div>
                          </div>
                        </Td>
                        <Td>
                          <div className="flex gap-1">
                            {s.isMember && <Badge tone="sky">Member</Badge>}
                            {s.isBuyer && <Badge tone="violet">Buyer</Badge>}
                            {!s.isMember && !s.isBuyer && <span className="text-xs text-muted">—</span>}
                          </div>
                        </Td>
                        <Td className="num">{s.slotsHeld.length}</Td>
                        <Td align="right">{formatPeso(s.paid)}</Td>
                        <Td align="right">{formatPeso(s.balance)}</Td>
                        <Td>
                          <span className="text-[13px]">{formatDate(s.nextDue)}</span>
                        </Td>
                        <Td>{s.overdueCount > 0 ? <Badge tone="red" dot>{s.overdueCount} overdue</Badge> : <StatusBadge status={p.active ? "Active" : "Inactive"} />}</Td>
                      </Tr>
                    ))}
                  </tbody>
                </Table>
              </div>
              <Pagination {...pp} onPage={pp.setPage} />
            </>
        )}
      </Card>
    </div>
  );
}
