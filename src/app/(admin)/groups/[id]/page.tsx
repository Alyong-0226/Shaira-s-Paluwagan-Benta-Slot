"use client";

import { Archive, ArchiveRestore, Grid3x3, Pencil, Send, Tag, UserMinus, UserPlus, UsersRound, Wallet } from "lucide-react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { useFlows } from "@/components/flows/flows-provider";
import { PersonPicker } from "@/components/flows/person-picker";
import { ConfirmDialog, Modal } from "@/components/ui/modal";
import { Avatar, Badge, Button, Callout, Card, DL, EmptyState, Field, Input, PageHeader, StatCard, StatusBadge, Table, Tabs, Td, Textarea, Th, Tr } from "@/components/ui/primitives";
import { PageSkeleton } from "@/components/ui/skeleton";
import { calcGroup, saleBlockers } from "@/lib/domain";
import { cn, formatDate, formatPeso } from "@/lib/format";
import { useData } from "@/lib/store";
import type { ID, Slot } from "@/lib/types";

type Tab = "slots" | "grid";

export default function GroupPage() {
  const { id } = useParams<{ id: string }>();
  const data = useData();
  const flows = useFlows();
  const router = useRouter();
  const [tab, setTab] = useState<Tab>("slots");
  const [assign, setAssign] = useState(false);
  const [assignee, setAssignee] = useState<ID | null>(null);
  const [assignBusy, setAssignBusy] = useState(false);
  const [unassign, setUnassign] = useState<Slot | null>(null);
  const [archiveOpen, setArchiveOpen] = useState(false);
  const [restoreOpen, setRestoreOpen] = useState(false);
  const [editOpen, setEditOpen] = useState(false);

  const view = useMemo(() => {
    if (!data) return null;
    const { db, idx, today } = data;
    const g = idx.group.get(id);
    if (!g) return null;
    const slots = db.slots.filter((s) => s.groupId === id).sort((a, b) => a.position - b.position);
    const cs = db.contributions.filter((c) => c.groupId === id);
    const dueSoFar = cs.filter((c) => c.dueDate <= today);
    const expected = dueSoFar.reduce((a, c) => a + c.amountDue, 0);
    const collected = cs.reduce((a, c) => a + Math.min(idx.paid.get(c.id) ?? 0, c.amountDue), 0);
    const overdue = cs.filter((c) => idx.cStatus.get(c.id) === "Overdue");
    const payouts = db.payouts.filter((p) => p.groupId === id);
    return {
      g,
      st: idx.groupStatus.get(id)!,
      calc: calcGroup(g),
      slots,
      expected,
      collected,
      overdue,
      released: payouts.filter((p) => p.release),
      releasedTotal: payouts.reduce((a, p) => a + (p.release?.amount ?? 0), 0),
    };
  }, [data, id]);

  if (!data) return <PageSkeleton cards={4} cols={8} />;
  if (!view)
    return (
      <Card>
        <EmptyState icon={UsersRound} title="Group not found" action={<Link href="/groups" className="text-sm text-primary-700">Back to groups</Link>} />
      </Card>
    );

  const { db, idx, actions } = data;
  const { g, st, calc } = view;
  const archived = !!g.archived;
  const canAdd = !archived && st !== "Completed" && st !== "Full";
  const pct = view.expected ? Math.round((Math.min(view.collected, view.expected) / view.expected) * 100) : 0;
  const takenIds = view.slots.map((s) => s.holderId).filter(Boolean) as ID[];

  return (
    <div>
      <PageHeader
        back={archived ? { href: "/settings#archived", label: "Archived Groups" } : { href: "/groups", label: "Paluwagan Management" }}
        title={g.name}
        description={
          <span className="flex flex-wrap items-center gap-2">
            {archived ? <Badge tone="gray">Archived</Badge> : <StatusBadge status={st} />}
            <span className="num">
              Members: {g.slotCount} · {formatPeso(g.contribution)} {g.frequency}
              {g.slotCount > 0 && ` · ${formatDate(g.startDate)} – ${formatDate(calc.endDate)}`}
            </span>
          </span>
        }
        actions={
          archived ? (
            <Button icon={ArchiveRestore} onClick={() => setRestoreOpen(true)}>
              Restore
            </Button>
          ) : (
            <>
              <Button variant="secondary" icon={Pencil} onClick={() => setEditOpen(true)}>
                Edit details
              </Button>
              <Button variant="secondary" icon={Archive} onClick={() => setArchiveOpen(true)}>
                Archive
              </Button>
              {canAdd && (
                <Button icon={UserPlus} onClick={() => { setAssign(true); setAssignee(null); }}>
                  Add Member
                </Button>
              )}
            </>
          )
        }
      />

      {g.archived && (
        <Callout tone="info" className="mb-4">Archived on {formatDate(g.archived.at.slice(0, 10))}</Callout>
      )}
      {g.description && <p className="-mt-2 mb-4 text-sm text-muted">{g.description}</p>}

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard label="Members" icon={UsersRound} value={g.slotCount} />
        <StatCard label="Payout amount" icon={Wallet} value={formatPeso(calc.payoutPerSlot)} />
        <StatCard
          label="Collected vs expected to date"
          icon={Wallet}
          tone="green"
          value={formatPeso(view.collected)}
          sub={
            <div>
              of {formatPeso(view.expected)} · {pct}%
              <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-slate-100">
                <div className="h-full rounded-full bg-emerald-500 transition-[width] duration-700" style={{ width: `${pct}%` }} />
              </div>
            </div>
          }
        />
        <StatCard label="Payouts released" icon={Send} tone="violet" value={`${view.released.length} / ${g.slotCount}`} sub={`${formatPeso(view.releasedTotal)} sent`} />
      </div>

      <Card className="mt-5 p-4 sm:p-5">
        <DL
          className="sm:grid-cols-3 lg:grid-cols-6"
          items={[
            { label: "Members", value: g.slotCount },
            { label: "Payment periods", value: calc.periods },
            { label: "Frequency", value: g.frequency === "weekly" ? "Weekly" : "Monthly" },
            { label: "Total per member", value: formatPeso(calc.totalPerSlot) },
            { label: "Expected collections", value: formatPeso(calc.expectedTotal) },
          ]}
        />
      </Card>

      <Card className="mt-5 overflow-hidden">
        <Tabs
          className="px-3 sm:px-4"
          value={tab}
          onChange={setTab}
          tabs={[
            { value: "slots", label: "Members & payouts", count: g.slotCount },
            { value: "grid", label: "Collection grid" },
          ]}
        />
        {tab === "slots" && view.slots.length === 0 ? (
          <EmptyState icon={UsersRound} title="No members yet" action={canAdd ? <Button icon={UserPlus} onClick={() => { setAssign(true); setAssignee(null); }}>Add Member</Button> : undefined} />
        ) : tab === "slots" ? (
          <Table className="min-w-[900px]">
            <thead>
              <tr>
                <Th align="center">Pos.</Th>
                <Th>Member</Th>
                <Th>Payout date</Th>
                <Th align="right">Paid</Th>
                <Th align="right">Balance</Th>
                <Th>Next due</Th>
                <Th>Payout</Th>
                <Th>Benta Slot</Th>
                <Th />
              </tr>
            </thead>
            <tbody>
              {view.slots.map((s) => {
                const po = idx.payoutBySlot.get(s.id)!;
                const sum = idx.slotSummary.get(s.id)!;
                const holder = s.holderId ? idx.person.get(s.holderId) : null;
                const orig = s.originalMemberId && s.originalMemberId !== s.holderId ? idx.person.get(s.originalMemberId) : null;
                const sale = idx.activeSale.get(s.id);
                const eligible = saleBlockers(db, idx, s.id).length === 0;
                const pst = idx.pStatus.get(po.id)!;
                return (
                  <Tr key={s.id} className={cn(sum.overdueCount > 0 && "bg-red-50/40")}>
                    <Td align="center" className="num font-medium">
                      {s.position}
                    </Td>
                    <Td>
                      {holder ? (
                        <div className="flex items-center gap-2.5">
                          <Avatar name={holder.fullName} size="sm" />
                          <div className="min-w-0">
                            <Link href={`/people/${holder.id}`} className="text-ink hover:text-primary-700">
                              {holder.fullName}
                            </Link>
                            {orig && <p className="text-xs text-violet-700">Bought from {orig.fullName}</p>}
                          </div>
                        </div>
                      ) : (
                        <span className="text-muted">—</span>
                      )}
                    </Td>
                    <Td className="text-[13px] whitespace-nowrap">
                      {formatDate(po.scheduledDate)}
                      <div className="num text-xs text-muted">{formatPeso(po.scheduledAmount)}</div>
                    </Td>
                    <Td align="right">{holder ? formatPeso(sum.paid) : "—"}</Td>
                    <Td align="right">{holder ? formatPeso(sum.balance) : "—"}</Td>
                    <Td className="text-[13px]">
                      {holder ? (sum.overdueCount ? <Badge tone="red">{sum.overdueCount} overdue</Badge> : formatDate(sum.nextDue)) : "—"}
                    </Td>
                    <Td>
                      <StatusBadge status={pst} />
                    </Td>
                    <Td>{sale ? <StatusBadge status={sale.status} /> : <span className="text-xs text-muted">—</span>}</Td>
                    <Td align="right">
                      <div className="flex justify-end gap-1">
                        {holder && !archived && !po.release && sum.paid === 0 && !sale && (
                          <Button size="sm" variant="ghost" icon={UserMinus} onClick={() => setUnassign(s)} aria-label={`Remove from position ${s.position}`}>
                            <span className="sr-only">Remove</span>
                          </Button>
                        )}
                        {eligible && !archived && (
                          <Button size="sm" variant="secondary" icon={Tag} onClick={() => flows.sellSlot(s.id)}>
                            Sell
                          </Button>
                        )}
                        {holder && !po.release && !archived && (pst === "Due" || pst === "Delayed") && (
                          <Button size="sm" icon={Send} onClick={() => flows.releasePayout(po.id)}>
                            Release
                          </Button>
                        )}
                      </div>
                    </Td>
                  </Tr>
                );
              })}
            </tbody>
          </Table>
        ) : (
          <CollectionGrid groupId={g.id} />
        )}
      </Card>

      {/* Assign slot */}
      <Modal
        open={assign}
        onClose={() => setAssign(false)}
        busy={assignBusy}
        icon={UserPlus}
        title={`Add Member to ${g.name} · position ${g.slotCount + 1}`}
        footer={
          <>
            <Button variant="secondary" onClick={() => setAssign(false)} disabled={assignBusy}>
              Cancel
            </Button>
            <Button
              disabled={!assignee}
              loading={assignBusy}
              loadingText="Assigning…"
              onClick={async () => {
                setAssignBusy(true);
                const r = await actions.assignSlot(g.id, assignee!);
                setAssignBusy(false);
                if (r.ok) setAssign(false);
              }}
            >
              Add Member
            </Button>
          </>
        }
      >
        {assignee && takenIds.includes(assignee) && (
          <Callout tone="warning" className="mb-3">
            This person already holds a position in this group.
          </Callout>
        )}
        <PersonPicker value={assignee} onChange={setAssignee} onCreateNew={() => flows.addPerson((newId) => setAssignee(newId))} autoFocus />
      </Modal>

      <ConfirmDialog
        open={!!unassign}
        onClose={() => setUnassign(null)}
        title={`Remove ${unassign?.holderId ? idx.person.get(unassign.holderId)?.fullName : ""} from ${g.name}?`}
        confirmLabel="Remove member"
        tone="warning"
        onConfirm={async () => (await actions.unassignSlot(g.id, unassign!.id)).ok}
      />
      <ConfirmDialog
        open={archiveOpen}
        onClose={() => setArchiveOpen(false)}
        tone="warning"
        title={`Archive ${g.name}?`}
        confirmLabel="Archive"
        loadingText="Archiving…"
        onConfirm={async () => {
          const ok = (await actions.archiveGroup(g.id)).ok;
          if (ok) router.push("/groups");
          return ok;
        }}
      />
      <ConfirmDialog
        open={restoreOpen}
        onClose={() => setRestoreOpen(false)}
        title={`Restore ${g.name}?`}
        confirmLabel="Restore"
        loadingText="Restoring…"
        onConfirm={async () => (await actions.restoreGroup(g.id)).ok}
      />
      <EditGroupModal open={editOpen} onClose={() => setEditOpen(false)} groupId={g.id} />
    </div>
  );
}

function CollectionGrid({ groupId }: { groupId: ID }) {
  const data = useData()!;
  const { db, idx } = data;
  const slots = db.slots.filter((s) => s.groupId === groupId).sort((a, b) => a.position - b.position);
  const g = idx.group.get(groupId)!;
  const periods = calcGroup(g).dueDates;
  const tone = { Paid: "bg-emerald-500", Overdue: "bg-red-500", Unpaid: "bg-slate-200" } as const;
  return (
    <div className="p-4 sm:p-5">
      <div className="mb-3 flex flex-wrap gap-3 text-xs text-muted">
        {Object.entries(tone).map(([k, c]) => (
          <span key={k} className="flex items-center gap-1.5">
            <span className={cn("size-3 rounded-sm", c)} /> {k}
          </span>
        ))}
        <span className="flex items-center gap-1.5">
          <span className="size-3 rounded-sm border border-dashed border-slate-300" /> Not assigned
        </span>
      </div>
      <div className="scroll-thin overflow-x-auto">
        <table className="border-separate border-spacing-1 text-xs">
          <thead>
            <tr>
              <th className="sticky left-0 bg-white pr-2 text-left font-normal text-muted">Slot</th>
              {periods.map((d, i) => (
                <th key={d} className="num w-7 font-normal text-muted" title={formatDate(d)}>
                  {i + 1}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {slots.map((s) => {
              const cs = idx.contributionsBySlot.get(s.id) ?? [];
              return (
                <tr key={s.id}>
                  <td className="sticky left-0 max-w-36 truncate bg-white pr-2 text-ink">
                    {s.position}. {s.holderId ? idx.person.get(s.holderId)?.fullName : "—"}
                  </td>
                  {periods.map((d, i) => {
                    const c = cs[i];
                    if (!c) return <td key={d}><span className="block size-6 rounded border border-dashed border-slate-300" /></td>;
                    const st = idx.cStatus.get(c.id)!;
                    const payer = c.payerId !== s.originalMemberId;
                    return (
                      <td key={d}>
                        <span
                          className={cn("block size-6 rounded transition-transform hover:scale-110", tone[st], payer && "ring-2 ring-violet-400 ring-offset-1")}
                          title={`Period ${c.period} · ${formatDate(c.dueDate)} · ${st}${payer ? ` · owed by ${idx.person.get(c.payerId ?? "")?.fullName}` : ""}`}
                        />
                      </td>
                    );
                  })}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function EditGroupModal({ open, onClose, groupId }: { open: boolean; onClose: () => void; groupId: ID }) {
  const data = useData()!;
  const g = data.idx.group.get(groupId)!;
  const [name, setName] = useState(g.name);
  const [desc, setDesc] = useState(g.description ?? "");
  const [busy, setBusy] = useState(false);
  /* eslint-disable react-hooks/set-state-in-effect */
  useEffect(() => {
    if (open) {
      setName(g.name);
      setDesc(g.description ?? "");
    }
  }, [open, g]);
  /* eslint-enable react-hooks/set-state-in-effect */
  return (
    <Modal
      open={open}
      onClose={onClose}
      busy={busy}
      icon={Pencil}
      title="Edit group details"
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={busy}>
            Cancel
          </Button>
          <Button
            loading={busy}
            loadingText="Saving…"
            onClick={async () => {
              setBusy(true);
              const r = await data.actions.updateGroupInfo(groupId, { name, description: desc, graceDays: g.graceDays });
              setBusy(false);
              if (r.ok) onClose();
            }}
          >
            Save changes
          </Button>
        </>
      }
    >
      <div className="grid gap-4">
        <Field label="Group name" required>
          <Input value={name} onChange={(e) => setName(e.target.value)} maxLength={60} />
        </Field>
        <Field label="Description">
          <Textarea value={desc} onChange={(e) => setDesc(e.target.value)} maxLength={300} />
        </Field>
        <Callout tone="info" icon={Grid3x3}>
          Contribution {formatPeso(g.contribution)}, {g.frequency}, {g.slotCount} members, starting {formatDate(g.startDate)}.
        </Callout>
      </div>
    </Modal>
  );
}

