"use client";

import { AlertTriangle, ArrowDownLeft, ArrowUpRight, Ban, CalendarCheck2, CalendarClock, Clock, ListOrdered, Send, UserPlus, UserX } from "lucide-react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useMemo, useState } from "react";
import { useFlows } from "@/components/flows/flows-provider";
import { PersonPicker } from "@/components/flows/person-picker";
import { ConfirmDialog, Modal } from "@/components/ui/modal";
import { Avatar, Badge, Button, Callout, Card, CardHeader, EmptyState, Field, Input, PageHeader, Pagination, SearchInput, Select, StatCard, StatusBadge, Table, Tabs, Td, Th, Tr } from "@/components/ui/primitives";
import { PageSkeleton } from "@/components/ui/skeleton";
import { addDays, cn, formatDate, formatPeso, relativeDays, todayISO } from "@/lib/format";
import { useData } from "@/lib/store";
import type { ID, Payout } from "@/lib/types";
import { SectionTabs } from "@/components/layout/section-tabs";
import { usePaged } from "@/lib/use-list";

type Tab = "upcoming" | "delayed" | "released" | "all";

export default function PayoutsPage() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <Payouts />
    </Suspense>
  );
}

function Payouts() {
  const data = useData();
  const flows = useFlows();
  const focus = useSearchParams().get("focus");
  const [tab, setTab] = useState<Tab>("upcoming");
  const [group, setGroup] = useState("all");
  const [q, setQ] = useState("");
  const [voiding, setVoiding] = useState<Payout | null>(null);
  const [assigning, setAssigning] = useState<{ groupId: ID } | null>(null);
  const [removing, setRemoving] = useState<{ groupId: ID; slotId: ID; name: string; position: number } | null>(null);

  const view = useMemo(() => {
    if (!data) return null;
    const { db, idx, today } = data;
    const live = db.payouts.filter((p) => !idx.group.get(p.groupId)?.archived);
    const term = q.trim().toLowerCase();
    const base = live.filter((p) => {
      if (group !== "all" && p.groupId !== group) return false;
      if (term) {
        const s = idx.slot.get(p.slotId)!;
        const n = `${idx.person.get(s.holderId ?? "")?.fullName ?? ""} ${idx.person.get(s.originalMemberId ?? "")?.fullName ?? ""}`.toLowerCase();
        if (!n.includes(term)) return false;
      }
      return true;
    });
    const by = (st: string[]) => base.filter((p) => st.includes(idx.pStatus.get(p.id)!));
    const upcoming = by(["Due", "Scheduled"]).sort((a, b) => a.scheduledDate.localeCompare(b.scheduledDate));
    const delayed = by(["Delayed"]).sort((a, b) => a.scheduledDate.localeCompare(b.scheduledDate));
    const released = by(["Released"]).sort((a, b) => b.release!.date.localeCompare(a.release!.date));
    const all = [...base].sort((a, b) => a.scheduledDate.localeCompare(b.scheduledDate));
    const sum = (ps: Payout[]) => ps.reduce((a, p) => a + p.scheduledAmount, 0);
    const next7 = live.filter((p) => !p.release && p.scheduledDate >= today && p.scheduledDate <= addDays(today, 7));
    const next30 = live.filter((p) => !p.release && p.scheduledDate >= today && p.scheduledDate <= addDays(today, 30));
    // Contributions collected and payouts released are kept in separate tables and totals.
    const groups = db.groups.filter((g) => !g.archived && (group === "all" || g.id === group));
    const contribByGroup = new Map<ID, { amt: number; n: number }>();
    for (const pay of db.payments) {
      if (pay.voided || pay.kind !== "contribution") continue;
      for (const a of pay.allocations) {
        const c = db.contributions.find((x) => x.id === a.contributionId);
        if (!c) continue;
        const r = contribByGroup.get(c.groupId) ?? { amt: 0, n: 0 };
        r.amt += a.amount;
        r.n++;
        contribByGroup.set(c.groupId, r);
      }
    }
    const collectedRows = groups.map((g) => ({ g, ...(contribByGroup.get(g.id) ?? { amt: 0, n: 0 }) }));
    const releasedRows = groups.map((g) => {
      const rel = live.filter((p) => p.groupId === g.id && p.release);
      return { g, n: rel.length, amt: rel.reduce((a, p) => a + p.release!.amount, 0), of: g.slotCount };
    });
    const order =
      group === "all"
        ? []
        : db.payouts.filter((p) => p.groupId === group).sort((a, b) => idx.slot.get(a.slotId)!.position - idx.slot.get(b.slotId)!.position);
    return {
      collectedRows,
      releasedRows,
      order,
      lists: { upcoming, delayed, released, all },
      scheduled: sum(live.filter((p) => !p.release)),
      releasedTotal: live.reduce((a, p) => a + (p.release?.amount ?? 0), 0),
      next7,
      next30,
      delayedCount: live.filter((p) => idx.pStatus.get(p.id) === "Delayed").length,
    };
  }, [data, group, q]);

  const rows = view?.lists[tab] ?? [];
  const paged = usePaged(rows, 15, `${tab}${group}${q}`);

  if (!data || !view) return <PageSkeleton cols={7} />;
  const { db, idx, actions, today } = data;
  const selGroup = group !== "all" ? idx.group.get(group) : undefined;
  const selStatus = selGroup ? idx.groupStatus.get(selGroup.id) : undefined;
  const canAssign = !!selGroup && selStatus !== "Completed" && selStatus !== "Full";

  return (
    <div>
      <PageHeader
        title="Payout Schedule"
        description="Payout order, dates and the member due each payout. Mark a payout Released with its date and reference. Contributions collected and payouts released are always kept separate."
        actions={
          <Button icon={Send} onClick={() => flows.releasePayout()}>
            Release Payout
          </Button>
        }
      />
      <SectionTabs section="groups" />
      <div className="mb-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard label="Scheduled, not released" icon={CalendarClock} value={formatPeso(view.scheduled)} />
        <StatCard label="Payouts released" icon={CalendarCheck2} tone="green" value={formatPeso(view.releasedTotal)} />
        <StatCard label="Next 7 days" icon={Clock} tone="amber" value={formatPeso(view.next7.reduce((a, p) => a + p.scheduledAmount, 0))} sub={`${view.next7.length} payout(s) · 30 days: ${view.next30.length}`} />
        <StatCard label="Delayed" icon={AlertTriangle} tone={view.delayedCount ? "red" : "gray"} value={view.delayedCount} />
      </div>

      <div className="mb-5 flex flex-col gap-2 sm:flex-row sm:items-center">
        <span className="text-[13px] text-muted">Show group</span>
        <Select value={group} onChange={(e) => setGroup(e.target.value)} aria-label="Paluwagan group" className="sm:w-64">
          <option value="all">All groups</option>
          {db.groups
            .filter((g) => !g.archived)
            .map((g) => (
              <option key={g.id} value={g.id}>
                {g.name}
              </option>
            ))}
        </Select>
      </div>

      {selGroup && (
        <Card className="mb-5 overflow-hidden">
          <CardHeader
            title={`Payout order · ${selGroup.name}`}
            icon={ListOrdered}
            action={
              canAssign ? (
                <Button size="sm" icon={UserPlus} onClick={() => setAssigning({ groupId: selGroup.id })}>
                  Add Member
                </Button>
              ) : undefined
            }
          />
          <Table>
            <thead>
              <tr>
                <Th align="center">Position</Th>
                <Th>Payout date</Th>
                <Th>Scheduled member</Th>
                <Th align="right">Payout amount</Th>
                <Th>Status</Th>
                <Th />
              </tr>
            </thead>
            <tbody>
              {view.order.map((p) => {
                const sl = idx.slot.get(p.slotId)!;
                const holder = sl.holderId ? idx.person.get(sl.holderId) : null;
                return (
                  <Tr key={p.id}>
                    <Td align="center" className="num font-medium">
                      {sl.position}
                    </Td>
                    <Td className="text-[13px] whitespace-nowrap">{formatDate(p.scheduledDate)}</Td>
                    <Td>{holder ? <Link href={`/people/${holder.id}`} className="hover:text-primary-700">{holder.fullName}</Link> : <span className="text-muted">Not assigned</span>}</Td>
                    <Td align="right">{formatPeso(p.scheduledAmount)}</Td>
                    <Td>
                      <StatusBadge status={idx.pStatus.get(p.id)!} />
                    </Td>
                    <Td align="right">
                      {holder && !p.release && (idx.slotSummary.get(sl.id)?.paid ?? 0) === 0 && !idx.activeSale.get(sl.id) && (
                        <Button size="sm" variant="ghost" icon={UserX} onClick={() => setRemoving({ groupId: selGroup.id, slotId: sl.id, name: holder.fullName, position: sl.position })}>
                          Remove
                        </Button>
                      )}
                    </Td>
                  </Tr>
                );
              })}
            </tbody>
          </Table>
        </Card>
      )}

      <Card className="overflow-hidden">
        <Tabs
          className="px-3 sm:px-4"
          value={tab}
          onChange={setTab}
          tabs={[
            { value: "upcoming", label: "Upcoming", count: view.lists.upcoming.length },
            { value: "delayed", label: "Delayed", count: view.lists.delayed.length },
            { value: "released", label: "Payout History", count: view.lists.released.length },
            { value: "all", label: "All", count: view.lists.all.length },
          ]}
        />
        <div className="flex flex-col gap-2 border-b border-line p-3 sm:flex-row sm:p-4">
          <SearchInput value={q} onChange={setQ} placeholder="Search by name" className="sm:w-72" />
        </div>
        {rows.length === 0 ? (
          <EmptyState icon={CalendarClock} title="No payouts in this view" />
        ) : (
          <>
            <Table className="min-w-[880px]">
              <thead>
                <tr>
                  <Th>Scheduled member</Th>
                  <Th>Group · position</Th>
                  <Th>Payout date</Th>
                  <Th align="right">Payout amount</Th>
                  <Th>Status</Th>
                  <Th>Release date &amp; reference</Th>
                  <Th />
                </tr>
              </thead>
              <tbody>
                {paged.rows.map((p) => {
                  const s = idx.slot.get(p.slotId)!;
                  const holder = s.holderId ? idx.person.get(s.holderId) : null;
                  const orig = s.originalMemberId !== s.holderId && s.originalMemberId ? idx.person.get(s.originalMemberId) : null;
                  const st = idx.pStatus.get(p.id)!;
                  const recipient = p.release ? idx.person.get(p.release.recipientId) : holder;
                  const sale = idx.activeSale.get(s.id);
                  return (
                    <Tr key={p.id} flash={focus === p.id} className={cn(st === "Delayed" && "bg-red-50/40", focus === p.id && "ring-2 ring-primary/40 ring-inset")}>
                      <Td>
                        {recipient ? (
                          <div className="flex items-center gap-2.5">
                            <Avatar name={recipient.fullName} size="sm" />
                            <div>
                              <Link href={`/people/${recipient.id}`} className="hover:text-primary-700">
                                {recipient.fullName}
                              </Link>
                              {orig && <p className="text-xs text-violet-700">Original member: {orig.fullName}</p>}
                            </div>
                          </div>
                        ) : (
                          <Badge tone="red">No recipient</Badge>
                        )}
                      </Td>
                      <Td>
                        <Link href={`/groups/${p.groupId}`} className="hover:text-primary-700">
                          {idx.group.get(p.groupId)!.name}
                        </Link>
                        <span className="text-muted"> · {s.position}</span>
                      </Td>
                      <Td className="text-[13px] whitespace-nowrap">
                        {formatDate(p.scheduledDate)}
                        {!p.release && <div className={cn("text-xs", st === "Delayed" ? "text-red-600" : "text-muted")}>{relativeDays(p.scheduledDate, today)}</div>}
                      </Td>
                      <Td align="right">{formatPeso(p.scheduledAmount)}</Td>
                      <Td>
                        <div className="flex flex-col items-start gap-1">
                          <StatusBadge status={st} />
                          {sale && sale.status !== "Completed" && <StatusBadge status={sale.status} />}
                        </div>
                      </Td>
                      <Td className="text-[13px]">
                        {p.release ? (
                          <>
                            {formatDate(p.release.date)} · <span className="num">{formatPeso(p.release.amount)}</span>
                            <div className="text-xs text-muted">
                              {p.release.method}
                              {p.release.reference ? ` · Ref ${p.release.reference}` : " · no reference"}
                              {p.release.deductedArrears > 0 && ` · ${formatPeso(p.release.deductedArrears)} arrears deducted`}
                            </div>
                          </>
                        ) : p.voidedReleases.length ? (
                          <span className="text-xs text-muted line-through">{p.voidedReleases.length} voided release(s)</span>
                        ) : (
                          <span className="text-muted">—</span>
                        )}
                      </Td>
                      <Td align="right">
                        {p.release ? (
                          <Button size="sm" variant="ghost" icon={Ban} className="text-red-600 hover:bg-red-50" onClick={() => setVoiding(p)}>
                            Void
                          </Button>
                        ) : holder ? (
                          <Button size="sm" variant={st === "Scheduled" ? "secondary" : "primary"} icon={Send} onClick={() => flows.releasePayout(p.id)}>
                            Release payout
                          </Button>
                        ) : null}
                      </Td>
                    </Tr>
                  );
                })}
              </tbody>
            </Table>
            <Pagination {...paged} onPage={paged.setPage} />
          </>
        )}
      </Card>
      <div className="mt-5 grid grid-cols-1 gap-5 lg:grid-cols-2">
        <Card className="overflow-hidden">
          <CardHeader title="Contributions collected" icon={ArrowDownLeft} description="Money in from members. Not combined with payouts." />
          <Table>
            <thead>
              <tr>
                <Th>Group</Th>
                <Th align="right">Payments</Th>
                <Th align="right">Collected</Th>
              </tr>
            </thead>
            <tbody>
              {view.collectedRows.map((r) => (
                <Tr key={r.g.id}>
                  <Td>{r.g.name}</Td>
                  <Td align="right" className="num">{r.n}</Td>
                  <Td align="right" className="text-emerald-700">{formatPeso(r.amt)}</Td>
                </Tr>
              ))}
            </tbody>
            <tfoot>
              <tr className="border-t border-line bg-slate-50 font-medium">
                <td className="px-4 py-2.5 text-[13px]">Total contributions collected</td>
                <td className="num px-4 py-2.5 text-right text-[13px]">{view.collectedRows.reduce((a, r) => a + r.n, 0)}</td>
                <td className="num px-4 py-2.5 text-right text-[13px] text-emerald-700">{formatPeso(view.collectedRows.reduce((a, r) => a + r.amt, 0))}</td>
              </tr>
            </tfoot>
          </Table>
        </Card>
        <Card className="overflow-hidden">
          <CardHeader title="Payouts released" icon={ArrowUpRight} description="Money out to members. Not combined with contributions." />
          <Table>
            <thead>
              <tr>
                <Th>Group</Th>
                <Th align="right">Released</Th>
                <Th align="right">Amount</Th>
              </tr>
            </thead>
            <tbody>
              {view.releasedRows.map((r) => (
                <Tr key={r.g.id}>
                  <Td>{r.g.name}</Td>
                  <Td align="right" className="num">
                    {r.n} / {r.of}
                  </Td>
                  <Td align="right" className="text-red-600">{formatPeso(r.amt)}</Td>
                </Tr>
              ))}
            </tbody>
            <tfoot>
              <tr className="border-t border-line bg-slate-50 font-medium">
                <td className="px-4 py-2.5 text-[13px]">Total payouts released</td>
                <td className="num px-4 py-2.5 text-right text-[13px]">{view.releasedRows.reduce((a, r) => a + r.n, 0)}</td>
                <td className="num px-4 py-2.5 text-right text-[13px] text-red-600">{formatPeso(view.releasedRows.reduce((a, r) => a + r.amt, 0))}</td>
              </tr>
            </tfoot>
          </Table>
        </Card>
      </div>

      <AssignPositionModal target={assigning} onClose={() => setAssigning(null)} />
      <ConfirmDialog
        open={!!removing}
        onClose={() => setRemoving(null)}
        tone="warning"
        title={`Remove ${removing?.name ?? ""} from position ${removing?.position ?? ""}?`}
        description="Their contribution schedule for this position is removed. Only allowed while nothing has been paid, released or sold for this position."
        confirmLabel="Remove"
        loadingText="Removing…"
        onConfirm={async () => (await actions.unassignSlot(removing!.groupId, removing!.slotId)).ok}
      />
      <ConfirmDialog
        open={!!voiding}
        onClose={() => setVoiding(null)}
        tone="danger"
        title="Void this payout release?"
        description={voiding?.release && `${formatPeso(voiding.release.amount)} released on ${formatDate(voiding.release.date)}. The release stays in history, the payout returns to not released, and you can record it again correctly.`}
        confirmLabel="Void release"
        loadingText="Voiding…"
        reason={{ label: "Reason for voiding", placeholder: "e.g. Wrong amount entered" }}
        onConfirm={async (reason) => (await actions.voidPayoutRelease(voiding!.id, reason)).ok}
      />
    </div>
  );
}

/** Add a member to the group at the next payout position (same rules as Add Member). */
function AssignPositionModal({ target, onClose }: { target: { groupId: ID } | null; onClose: () => void }) {
  const data = useData();
  const [personId, setPersonId] = useState<ID | null>(null);
  const [joinedAt, setJoinedAt] = useState(todayISO());
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  if (!data || !target) return null;
  const g = data.idx.group.get(target.groupId)!;
  const close = () => {
    setPersonId(null);
    setError(null);
    onClose();
  };
  return (
    <Modal
      open
      onClose={close}
      busy={busy}
      icon={UserPlus}
      title={`Add Member to ${g.name} · position ${g.slotCount + 1}`}
      footer={
        <>
          <Button variant="secondary" onClick={close} disabled={busy}>
            Cancel
          </Button>
          <Button
            loading={busy}
            loadingText="Assigning…"
            disabled={!personId}
            onClick={async () => {
              if (!personId) return;
              setBusy(true);
              const r = await data.actions.assignSlot(target.groupId, personId, joinedAt);
              setBusy(false);
              if (r.ok) close();
              else setError(r.error);
            }}
          >
            Add Member
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <Field label="Member" required>
          <PersonPicker value={personId} onChange={setPersonId} autoFocus />
        </Field>
        <Field label="Date Joined" required>
          <Input type="date" value={joinedAt} max={todayISO()} onChange={(e) => setJoinedAt(e.target.value)} />
        </Field>
        {error && <Callout tone="error" icon={AlertTriangle}>{error}</Callout>}
      </div>
    </Modal>
  );
}
