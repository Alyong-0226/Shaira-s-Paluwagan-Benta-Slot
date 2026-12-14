"use client";

import { AlertTriangle, CalendarClock, ChevronDown, Clock, Pencil, Trash2, UserCheck, UserX, UsersRound, Wallet } from "lucide-react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { useFlows } from "@/components/flows/flows-provider";
import { PaymentsTable } from "@/components/payments-table";
import { ConfirmDialog } from "@/components/ui/modal";
import { Badge, Button, Callout, Card, CardHeader, DL, EmptyState, PageHeader, StatCard, StatusBadge, Table, Tabs, Td, Th, Tr } from "@/components/ui/primitives";
import { ProfileSkeleton } from "@/components/ui/skeleton";
import { calcGroup, remainingOn, slotJoinedAt, slotPaymentStatus } from "@/lib/domain";
import { cn, formatDate, formatDateShort, formatPeso, relativeDays } from "@/lib/format";
import { useData } from "@/lib/store";

type Tab = "contributions" | "payments" | "payouts";

export default function PersonPage() {
  const { id } = useParams<{ id: string }>();
  const data = useData();
  const flows = useFlows();
  const router = useRouter();
  const [tab, setTab] = useState<Tab>("contributions");
  const [schedOpen, setSchedOpen] = useState<Set<string>>(new Set());
  const [confirm, setConfirm] = useState<"inactive" | "active" | "delete" | null>(null);

  const view = useMemo(() => {
    if (!data) return null;
    const { db, idx } = data;
    const p = idx.person.get(id);
    if (!p) return null;
    const slots = db.slots.filter((s) => s.holderId === id || s.originalMemberId === id);
    const contributions = db.contributions.filter((c) => c.payerId === id).sort((a, b) => a.dueDate.localeCompare(b.dueDate));
    const payments = db.payments.filter((x) => x.personId === id).sort((a, b) => b.recordedAt.localeCompare(a.recordedAt));
    const payouts = db.payouts.filter((po) => po.release?.recipientId === id);
    const sold = db.sales.filter((s) => s.sellerId === id);
    const bought = db.sales.filter((s) => s.buyerId === id);
    return { p, s: idx.personSummary.get(id)!, slots, contributions, payments, payouts, sold, bought };
  }, [data, id]);

  if (!data) return <ProfileSkeleton />;
  if (!view)
    return (
      <Card>
        <EmptyState icon={UserX} title="Person not found" description="This record does not exist or was removed." action={<Link href="/people" className="text-sm text-primary-700">Back to People</Link>} />
      </Card>
    );

  const { idx, actions, today } = data;
  const { p, s } = view;
  const held = view.slots.filter((x) => x.holderId === id || x.originalMemberId === id);
  const soldSlots = view.slots.filter((x) => x.holderId !== id);
  const canDelete = !view.slots.length && !view.payments.length && !view.sold.length && !view.bought.length;

  return (
    <div>
      <PageHeader
        back={{ href: "/people", label: "Member Management" }}
        title={p.fullName}
        description={
          <span className="flex flex-wrap items-center gap-1.5">
            {s.isMember && <Badge tone="sky">Member</Badge>}
            {s.isBuyer && <Badge tone="violet">Buyer</Badge>}
            <StatusBadge status={p.active ? "Active" : "Inactive"} />
            <span className="ml-1">Registered {formatDate(p.createdAt)}</span>
          </span>
        }
        actions={
          <>
            <Button variant="secondary" icon={Pencil} onClick={() => flows.editPerson(p)}>
              Edit
            </Button>
            <Button variant="secondary" icon={UsersRound} onClick={() => flows.joinGroup(p.id)} disabled={!p.active}>
              Add to a Group
            </Button>
            {p.active ? (
              <Button variant="secondary" icon={UserX} onClick={() => setConfirm("inactive")}>
                Mark inactive
              </Button>
            ) : (
              <Button variant="secondary" icon={UserCheck} onClick={() => setConfirm("active")}>
                Mark active
              </Button>
            )}
            {canDelete && (
              <Button variant="outline-danger" icon={Trash2} onClick={() => setConfirm("delete")}>
                Delete
              </Button>
            )}
            <Button icon={Wallet} onClick={() => flows.recordPayment(p.id)} disabled={!view.contributions.some((c) => idx.cStatus.get(c.id) !== "Paid")}>
              Approve Payment
            </Button>
          </>
        }
      />

      {s.incomplete && (
        <Callout tone="warning" icon={AlertTriangle} className="mb-4" title="Incomplete record">
          Missing {[!p.contactNumber && "contact number", !p.messengerName && "Messenger name"].filter(Boolean).join(" and ")}. Edit the record so you can reach them about payments.
        </Callout>
      )}

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard label="Total paid" icon={Wallet} tone="green" value={formatPeso(s.paid)} />
        <StatCard label="Remaining balance" icon={Clock} tone="sky" value={formatPeso(s.balance)} />
        <StatCard label="Overdue" icon={AlertTriangle} tone={s.overdueCount ? "red" : "gray"} value={s.overdueCount ? formatPeso(s.overdueAmount) : "None"} sub={`${s.overdueCount} period(s)`} />
        <StatCard label="Next due" icon={CalendarClock} tone="amber" value={s.nextDue ? formatDate(s.nextDue) : "—"} sub={s.nextDue ? relativeDays(s.nextDue, today) : "Nothing due"} />
      </div>

      <div className="mt-5 grid grid-cols-1 gap-5 lg:grid-cols-3">
        <Card>
          <CardHeader title="Details" />
          <div className="p-4 sm:p-5">
            <DL
              className="sm:grid-cols-1"
              items={[
                { label: "Member's Full Name", value: p.fullName },
                { label: "Contact Number", value: p.contactNumber || <span className="text-amber-600">Not provided</span> },
                { label: "Messenger name", value: p.messengerName || <span className="text-amber-600">Not provided</span> },
                { label: "Address", value: p.address || "—" },
                { label: "Notes", value: p.notes || "—" },
              ]}
            />
          </div>
        </Card>

        <div className="lg:col-span-2">
          <div className="mb-3 flex flex-wrap items-end justify-between gap-2">
            <div>
              <h2 className="text-[15px] font-semibold text-ink">Paluwagan groups joined</h2>
            </div>
            <Button size="sm" variant="secondary" icon={UsersRound} onClick={() => flows.joinGroup(p.id)} disabled={!p.active}>
              Add to a Group
            </Button>
          </div>
          {held.length === 0 ? (
            <Card>
              <EmptyState icon={CalendarClock} title="Not in a group yet" description="Use “Add to a Group” to put this member in a Paluwagan group." />
            </Card>
          ) : (
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2">
              {held.map((sl) => {
                const g = idx.group.get(sl.groupId)!;
                const calc = calcGroup(g);
                const po = idx.payoutBySlot.get(sl.id)!;
                const mine = (idx.contributionsBySlot.get(sl.id) ?? []).filter((c) => c.payerId === id);
                const paid = mine.reduce((a, c) => a + Math.min(idx.paid.get(c.id) ?? 0, c.amountDue), 0);
                const bal = mine.reduce((a, c) => a + remainingOn(idx, c), 0);
                const od = mine.filter((c) => idx.cStatus.get(c.id) === "Overdue").length;
                const ps = slotPaymentStatus(idx, sl.id);
                const joined = sl.holderId === id ? slotJoinedAt(data.db, idx, sl) : (sl.joinedAt ?? g.createdAt);
                const bought = sl.originalMemberId !== id;
                return (
                  <Card key={sl.id} className="flex flex-col">
                    <div className="flex items-start justify-between gap-2 border-b border-line px-4 py-3">
                      <div className="min-w-0">
                        <div className="text-[11px] font-medium tracking-wide text-muted uppercase">Paluwagan Group Joined</div>
                        <Link href={`/groups/${g.id}`} className="block truncate font-semibold text-ink hover:text-primary-700">
                          {g.name}
                        </Link>
                      </div>
                      <div className="flex shrink-0 flex-col items-end gap-1">
                        {!bought && <StatusBadge status={ps.status} />}
                        {bought && <Badge tone="violet">Bought via Benta Slot</Badge>}
                        {sl.originalMemberId === id && sl.holderId !== id && <Badge tone="violet">Payout sold</Badge>}
                      </div>
                    </div>
                    <dl className="grid grid-cols-2 gap-x-3 gap-y-2.5 px-4 py-3 text-[13px]">
                      <Item label="Contribution Amount" value={<span className="num">{formatPeso(g.contribution)}</span>} />
                      <Item label="Payment Schedule" value={<>{g.frequency === "weekly" ? "Weekly" : "Monthly"}<div className="text-xs text-muted">{formatDateShort(calc.dueDates[0])} – {formatDate(calc.endDate)}</div></>} />
                      <Item label="Date Joined" value={joined ? formatDate(joined) : "—"} />
                      <Item
                        label="Payment Status"
                        value={
                          bought ? (
                            <>
                              No contributions
                              <div className="text-xs text-muted">The seller, {idx.person.get(sl.originalMemberId ?? "")?.fullName ?? "the original member"}, keeps paying this slot</div>
                            </>
                          ) : (
                          <>
                            {ps.status}
                            <div className="text-xs text-muted">
                              {ps.status === "Overdue" ? `${od} period(s) overdue` : ps.current ? `Period ${ps.current.period} · due ${formatDateShort(ps.current.dueDate)}` : "All periods paid"}
                            </div>
                          </>
                          )
                        }
                      />
                      <Item label="Total Amount Paid" value={<span className="num font-semibold text-green-700">{formatPeso(paid)}</span>} />
                      <Item label="Remaining Balance" value={<span className="num font-semibold">{formatPeso(bal)}</span>} />
                      <Item
                        label="Payout Position or Schedule"
                        wide
                        value={
                          <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
                            <span>
                              Position {sl.position} · {formatDate(po.scheduledDate)} · <span className="num">{formatPeso(po.scheduledAmount)}</span>
                              {sl.holderId !== id && <> · goes to {idx.person.get(sl.holderId ?? "")?.fullName}</>}
                            </span>
                            <StatusBadge status={idx.pStatus.get(po.id)!} />
                          </span>
                        }
                      />
                    </dl>
                    <div className="mt-auto border-t border-line">
                      <button
                        type="button"
                        aria-expanded={schedOpen.has(sl.id)}
                        onClick={() =>
                          setSchedOpen((x) => {
                            const n = new Set(x);
                            if (n.has(sl.id)) n.delete(sl.id);
                            else n.add(sl.id);
                            return n;
                          })
                        }
                        className="flex w-full items-center justify-between px-4 py-2.5 text-[13px] font-medium text-primary-700 hover:bg-slate-50"
                      >
                        Payment schedule ({mine.filter((c) => idx.cStatus.get(c.id) === "Paid").length} of {mine.length} paid)
                        <ChevronDown className={cn("size-4 transition-transform", schedOpen.has(sl.id) && "rotate-180")} />
                      </button>
                      {schedOpen.has(sl.id) && (
                        <div className="scroll-thin max-h-72 animate-fade-in overflow-y-auto border-t border-line">
                          <table className="w-full text-[13px]">
                            <thead className="sticky top-0 bg-slate-50 text-left text-[11px] tracking-wide text-muted uppercase">
                              <tr>
                                <th className="px-4 py-2 font-medium">Period</th>
                                <th className="px-2 py-2 font-medium">Due Date</th>
                                <th className="px-2 py-2 text-right font-medium">Amount</th>
                                <th className="px-4 py-2 font-medium">Status</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-line">
                              {mine
                                .slice()
                                .sort((a, b) => a.period - b.period)
                                .map((c) => (
                                  <tr key={c.id}>
                                    <td className="px-4 py-1.5 whitespace-nowrap">
                                      {g.frequency === "weekly" ? "Week" : "Month"} {c.period}
                                    </td>
                                    <td className="px-2 py-1.5 whitespace-nowrap">{formatDateShort(c.dueDate)}</td>
                                    <td className="num px-2 py-1.5 text-right">{formatPeso(c.amountDue)}</td>
                                    <td className="px-4 py-1.5">
                                      <StatusBadge status={idx.cStatus.get(c.id)!} />
                                    </td>
                                  </tr>
                                ))}
                            </tbody>
                          </table>
                        </div>
                      )}
                    </div>
                  </Card>
                );
              })}
            </div>
          )}
          {soldSlots.length > 0 && (
            <p className="mt-3 text-[13px] text-muted">
              Sold through Benta Slot:{" "}
              {soldSlots.map((sl, i) => (
                <span key={sl.id}>
                  {i > 0 && ", "}
                  <Link href={`/groups/${sl.groupId}`} className="text-primary-700 hover:underline">
                    {idx.group.get(sl.groupId)?.name} position {sl.position}
                  </Link>
                </span>
              ))}
              . The buyer receives the payout; this member keeps paying the contributions.
            </p>
          )}
        </div>
      </div>

      {(view.sold.length > 0 || view.bought.length > 0) && (
        <Card className="mt-5 overflow-hidden">
          <CardHeader title="Benta Slot" description="Slots sold (as seller) and bought (as buyer), with proceeds and payouts." />
          <Table>
            <thead>
              <tr>
                <Th>Slot</Th>
                <Th>Role</Th>
                <Th>Other party</Th>
                <Th align="right">Selling price</Th>
                <Th>Seller proceeds</Th>
                <Th>Payout</Th>
                <Th>Sale status</Th>
              </tr>
            </thead>
            <tbody>
              {[...view.sold, ...view.bought].map((sale) => {
                const sl = idx.slot.get(sale.slotId)!;
                const po = idx.payoutBySlot.get(sl.id)!;
                const seller = sale.sellerId === id;
                return (
                  <Tr key={sale.id + (seller ? "s" : "b")}>
                    <Td>
                      {idx.group.get(sl.groupId)!.name} · position {sl.position}
                    </Td>
                    <Td>
                      <Badge tone={seller ? "gray" : "violet"}>{seller ? "Seller" : "Buyer"}</Badge>
                    </Td>
                    <Td>{idx.person.get((seller ? sale.buyerId : sale.sellerId) ?? "")?.fullName ?? "—"}</Td>
                    <Td align="right">{formatPeso(sale.price)}</Td>
                    <Td className="text-[13px]">{sale.sellerPaid ? `Paid ${formatDate(sale.sellerPaid.date)}` : sale.status === "Transferred" || sale.status === "Completed" ? <Badge tone="amber">Not yet paid</Badge> : "—"}</Td>
                    <Td className="text-[13px]">{po.release ? `Released ${formatDate(po.release.date)}` : `${formatPeso(po.scheduledAmount)} on ${formatDate(po.scheduledDate)}`}</Td>
                    <Td>
                      <StatusBadge status={sale.status} />
                    </Td>
                  </Tr>
                );
              })}
            </tbody>
          </Table>
        </Card>
      )}

      <Card className="mt-5 overflow-hidden">
        <Tabs
          className="px-3 sm:px-4"
          value={tab}
          onChange={setTab}
          tabs={[
            { value: "contributions", label: "Contributions", count: view.contributions.length },
            { value: "payments", label: "Payment history", count: view.payments.length },
            { value: "payouts", label: "Payouts received", count: view.payouts.length },
          ]}
        />
        {tab === "contributions" &&
          (view.contributions.length === 0 ? (
            <EmptyState icon={Clock} title="No contributions owed" />
          ) : (
            <Table>
              <thead>
                <tr>
                  <Th>Group · position</Th>
                  <Th align="center">Period</Th>
                  <Th>Due date</Th>
                  <Th align="right">Amount due</Th>
                  <Th align="right">Paid</Th>
                  <Th>Status</Th>
                </tr>
              </thead>
              <tbody>
                {view.contributions.map((c) => {
                  const st = idx.cStatus.get(c.id)!;
                  return (
                    <Tr key={c.id} className={cn(st === "Overdue" && "bg-red-50/40")}>
                      <Td>
                        {idx.group.get(c.groupId)!.name} · {idx.slot.get(c.slotId)!.position}
                      </Td>
                      <Td align="center" className="num">
                        {c.period}
                      </Td>
                      <Td className="text-[13px]">{formatDate(c.dueDate)}</Td>
                      <Td align="right">{formatPeso(c.amountDue)}</Td>
                      <Td align="right">{formatPeso(Math.min(idx.paid.get(c.id) ?? 0, c.amountDue))}</Td>
                      <Td>
                        <StatusBadge status={st} />
                      </Td>
                    </Tr>
                  );
                })}
              </tbody>
            </Table>
          ))}
        {tab === "payments" && <PaymentsTable payments={view.payments} showPerson={false} />}
        {tab === "payouts" &&
          (view.payouts.length === 0 ? (
            <EmptyState icon={CalendarClock} title="No payouts received yet" />
          ) : (
            <Table>
              <thead>
                <tr>
                  <Th>Group · position</Th>
                  <Th>Released</Th>
                  <Th align="right">Amount sent</Th>
                  <Th>Method</Th>
                  <Th>Recorded by</Th>
                </tr>
              </thead>
              <tbody>
                {view.payouts.map((po) => (
                  <Tr key={po.id}>
                    <Td>
                      {idx.group.get(po.groupId)!.name} · {idx.slot.get(po.slotId)!.position}
                    </Td>
                    <Td className="text-[13px]">{formatDate(po.release!.date)}</Td>
                    <Td align="right">{formatPeso(po.release!.amount)}</Td>
                    <Td className="text-[13px]">
                      {po.release!.method}
                      {po.release!.reference && <div className="text-xs text-muted">{po.release!.reference}</div>}
                    </Td>
                    <Td className="text-xs text-muted">{po.release!.recordedBy}</Td>
                  </Tr>
                ))}
              </tbody>
            </Table>
          ))}
      </Card>

      <ConfirmDialog
        open={confirm === "inactive" || confirm === "active"}
        onClose={() => setConfirm(null)}
        title={confirm === "inactive" ? `Mark ${p.fullName} inactive?` : `Mark ${p.fullName} active?`}
        description={
          confirm === "inactive"
            ? "Inactive people are hidden from pickers. Their slots, balances and history stay unchanged."
            : "They will appear in pickers again."
        }
        confirmLabel={confirm === "inactive" ? "Mark inactive" : "Mark active"}
        loadingText="Saving…"
        onConfirm={async () => (await actions.setPersonActive(p.id, confirm === "active")).ok}
      />
      <ConfirmDialog
        open={confirm === "delete"}
        onClose={() => setConfirm(null)}
        tone="danger"
        title={`Delete ${p.fullName}?`}
        description="This person has no slots or money history, so the record can be removed. This cannot be undone."
        confirmLabel="Delete person"
        loadingText="Deleting…"
        onConfirm={async () => {
          const r = await actions.deletePerson(p.id);
          if (r.ok) router.push("/people");
          return r.ok;
        }}
      />
    </div>
  );
}

function Item({ label, value, wide }: { label: string; value: React.ReactNode; wide?: boolean }) {
  return (
    <div className={wide ? "col-span-2" : undefined}>
      <dt className="text-[11px] font-medium tracking-wide text-muted uppercase">{label}</dt>
      <dd className="mt-0.5 text-ink">{value}</dd>
    </div>
  );
}
