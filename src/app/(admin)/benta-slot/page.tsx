"use client";

import { ArrowLeftRight, ArrowRight, BadgeCheck, Ban, ChevronDown, HandCoins, RotateCcw, Send, ShoppingBag, Tag, UserCheck } from "lucide-react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useMemo, useState } from "react";
import { FinishSaleModal, ReverseModal, SellerPaidModal } from "@/components/flows/benta";
import { useFlows } from "@/components/flows/flows-provider";
import { ConfirmDialog } from "@/components/ui/modal";
import { Badge, Button, Card, EmptyState, PageHeader, StatCard, StatusBadge, Tabs } from "@/components/ui/primitives";
import { PageSkeleton } from "@/components/ui/skeleton";
import { takeoverContributions } from "@/lib/domain";
import { cn, formatDate, formatPeso } from "@/lib/format";
import { useData } from "@/lib/store";
import { SectionTabs } from "@/components/layout/section-tabs";
import type { SaleStatus, SlotSale } from "@/lib/types";

type Tab = "active" | SaleStatus;


export default function BentaPage() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <Benta />
    </Suspense>
  );
}

function Benta() {
  const data = useData();
  const flows = useFlows();
  const focus = useSearchParams().get("focus");
  const [tab, setTab] = useState<Tab>("active");
  const [open, setOpen] = useState<string | null>(focus);
  const [finish, setFinish] = useState<SlotSale | null>(null);
  const [sellerPaid, setSellerPaid] = useState<SlotSale | null>(null);
  const [reverse, setReverse] = useState<SlotSale | null>(null);
  const [cancel, setCancel] = useState<SlotSale | null>(null);

  const view = useMemo(() => {
    if (!data) return null;
    const { db } = data;
    const sales = [...db.sales].sort((a, b) => (b.reservedAt ?? b.listedAt).localeCompare(a.reservedAt ?? a.listedAt));
    const count = (s: SaleStatus) => sales.filter((x) => x.status === s).length;
    return {
      sales,
      count,
      pending: sales.filter((s) => (s.status === "Transferred" || s.status === "Completed") && !s.sellerPaid),
      active: sales.filter((s) => s.status === "Available" || s.status === "Reserved" || s.status === "Transferred" || ((s.status === "Completed") && !s.sellerPaid)),
    };
  }, [data]);

  if (!data || !view) return <PageSkeleton cols={7} />;
  const { db, idx, actions } = data;
  const list = tab === "active" ? view.active : view.sales.filter((s) => s.status === tab);

  return (
    <div>
      <PageHeader
        title="Benta Slot Management"
        description="A member sells a future payout for cash now. The buyer receives the payout; the seller keeps paying the contributions."
        actions={
          <Button icon={Tag} onClick={() => flows.sellSlot()}>
            Sell a Slot
          </Button>
        }
      />
      <SectionTabs section="benta" />

      <div className="mb-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard label="Available" icon={Tag} value={view.count("Available")} />
        <StatCard label="Reserved" icon={UserCheck} tone="amber" value={view.count("Reserved")} />
        <StatCard label="Transferred" icon={ArrowLeftRight} tone="violet" value={view.count("Transferred")} />
        <StatCard
          label="Seller proceeds to pay"
          icon={HandCoins}
          tone={view.pending.length ? "red" : "gray"}
          value={formatPeso(view.pending.reduce((a, s) => a + s.price, 0))}
          sub={`${view.pending.length} seller(s) not yet paid`}
        />
      </div>

      <Card className="overflow-hidden">
        <Tabs
          className="px-3 sm:px-4"
          value={tab}
          onChange={setTab}
          tabs={[
            { value: "active", label: "Needs action", count: view.active.length },
            { value: "Cancelled", label: "Cancelled", count: view.count("Cancelled") },
          ]}
        />
        {list.length === 0 ? (
          <EmptyState icon={ShoppingBag} title="Nothing here" action={<Button size="sm" icon={Tag} onClick={() => flows.sellSlot()}>Sell a Slot</Button>} />
        ) : (
          <ul className="divide-y divide-line">
            {list.map((sale) => {
              const s = idx.slot.get(sale.slotId)!;
              const g = idx.group.get(s.groupId)!;
              const po = idx.payoutBySlot.get(s.id)!;
              const seller = idx.person.get(sale.sellerId)!;
              const buyer = sale.buyerId ? idx.person.get(sale.buyerId) : null;
              const expanded = open === sale.id;
              const purchase = db.payments.find((p) => p.id === sale.buyerPaymentId);
              const sellerContribs = sale.transferredAt ? (idx.contributionsBySlot.get(s.id) ?? []).filter((c) => c.payerId === sale.sellerId && c.dueDate >= sale.transferredAt!) : [];
              const sellerContribPaid = sellerContribs.reduce((a, c) => a + Math.min(idx.paid.get(c.id) ?? 0, c.amountDue), 0);
              const sellerOwes = sellerContribs.reduce((a, c) => a + c.amountDue, 0) - sellerContribPaid;
              const preview = sale.status === "Available" || sale.status === "Reserved" ? takeoverContributions(idx, s.id, data.today) : [];
              return (
                <li key={sale.id} className={cn("transition-colors", focus === sale.id && "animate-flash")}>
                  <div className="flex flex-col gap-3 px-4 py-4 sm:px-5 lg:flex-row lg:items-center">
                    <button className="flex min-w-0 flex-1 items-center gap-3 text-left" onClick={() => setOpen(expanded ? null : sale.id)} aria-expanded={expanded}>
                      <ChevronDown className={cn("size-4 shrink-0 text-muted transition-transform duration-200", expanded && "rotate-180")} />
                      <div className="min-w-0 flex-1">
                        <p className="flex flex-wrap items-center gap-2 text-sm text-ink">
                          <span className="font-medium">
                            {g.name} · position {s.position}
                          </span>
                          <StatusBadge status={sale.status} />
                          {(sale.status === "Transferred" || sale.status === "Completed") && !sale.sellerPaid && <Badge tone="amber">Seller not yet paid</Badge>}
                          {sale.reversed && <Badge tone="red">Reversed</Badge>}
                        </p>
                        <p className="mt-0.5 truncate text-[13px] text-muted">
                          {seller.fullName} <ArrowRight className="inline size-3" /> {buyer?.fullName ?? "no buyer yet"} · price {formatPeso(sale.price)} · payout {formatPeso(po.scheduledAmount)} on {formatDate(po.scheduledDate)}
                        </p>
                      </div>
                    </button>
                    <div className="flex flex-wrap gap-2 pl-7 lg:pl-0">
                      {sale.status === "Available" && (
                        <Button size="sm" icon={UserCheck} onClick={() => setFinish(sale)}>
                          Add buyer
                        </Button>
                      )}
                      {sale.status === "Reserved" && (
                        <Button size="sm" icon={ArrowLeftRight} onClick={() => setFinish(sale)}>
                          Record buyer payment
                        </Button>
                      )}
                      {(sale.status === "Available" || sale.status === "Reserved") && (
                        <Button size="sm" variant="secondary" icon={Ban} onClick={() => setCancel(sale)}>
                          Cancel
                        </Button>
                      )}
                      {(sale.status === "Transferred" || sale.status === "Completed") && !sale.sellerPaid && (
                        <Button size="sm" icon={BadgeCheck} onClick={() => setSellerPaid(sale)}>
                          Mark Seller Paid
                        </Button>
                      )}
                      {sale.status === "Transferred" && !po.release && idx.pStatus.get(po.id) !== "Scheduled" && (
                        <Button size="sm" variant="secondary" icon={Send} onClick={() => flows.releasePayout(po.id)}>
                          Release payout
                        </Button>
                      )}
                      {sale.status === "Transferred" && (
                        <Button size="sm" variant="outline-danger" icon={RotateCcw} onClick={() => setReverse(sale)}>
                          Reverse
                        </Button>
                      )}
                    </div>
                  </div>
                  {expanded && (
                    <div className="animate-fade-in border-t border-line bg-slate-50/50 px-4 py-4 sm:px-5">
                      {preview.length > 0 && (
                        <p className="mb-3 text-[13px] text-muted">
                          After the transfer the seller keeps paying {preview.length} contribution(s): {preview.map((c) => formatDate(c.dueDate)).join(", ")}.
                        </p>
                      )}
                      <p className="mb-2 text-xs font-medium tracking-wide text-muted uppercase">Four separate money records</p>
                      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                        <Record title="1 · Buyer's slot purchase" dir="in" amount={purchase && !purchase.voided ? purchase.amount : null} note={purchase ? `${formatDate(purchase.dateReceived)} · ${purchase.method}${purchase.reference ? ` · ${purchase.reference}` : ""}` : "Not yet received"} />
                        <Record title="2 · Seller proceeds" dir="out" amount={sale.sellerPaid ? sale.price : null} note={sale.sellerPaid ? `Paid ${formatDate(sale.sellerPaid.date)} · ${sale.sellerPaid.method}` : sale.status === "Transferred" || sale.status === "Completed" ? "Not yet paid" : "After transfer"} />
                        <Record title="3 · Seller contributions" dir="in" amount={buyer && sellerContribs.length ? sellerContribPaid : null} note={sellerContribs.length ? `${formatPeso(sellerOwes)} still owed by seller` : "After transfer"} />
                        <Record title="4 · Payout to buyer" dir="out" amount={po.release && po.release.recipientId === sale.buyerId ? po.release.amount : null} note={po.release ? `Released ${formatDate(po.release.date)}` : `Scheduled ${formatDate(po.scheduledDate)}`} />
                      </div>
                      <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted">
                        <span>Listed {formatDate(sale.listedAt)}</span>
                        {sale.reservedAt && <span>Reserved {formatDate(sale.reservedAt)}</span>}
                        {sale.transferredAt && <span>Transferred {formatDate(sale.transferredAt)}</span>}
                        {sale.cancelled && <span>Cancelled: {sale.cancelled.reason}</span>}
                        {sale.reversed && <span>Reversed: {sale.reversed.reason}</span>}
                        <Link href={`/groups/${g.id}`} className="text-primary-700 hover:underline">
                          Open group
                        </Link>
                      </div>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </Card>

      <FinishSaleModal sale={finish} onClose={() => setFinish(null)} onAddPerson={(cb) => flows.addPerson(cb)} />
      <SellerPaidModal sale={sellerPaid} onClose={() => setSellerPaid(null)} />
      <ReverseModal sale={reverse} onClose={() => setReverse(null)} />
      <ConfirmDialog
        open={!!cancel}
        onClose={() => setCancel(null)}
        tone="warning"
        title="Cancel this sale?"
        description="The sale stops before transfer and the slot can be listed again. No money has been recorded from the buyer yet."
        confirmLabel="Cancel sale"
        loadingText="Cancelling…"
        reason={{ label: "Reason", placeholder: "e.g. Buyer backed out" }}
        onConfirm={async (reason) => (await actions.cancelSale(cancel!.id, reason)).ok}
      />
    </div>
  );
}

function Record({ title, dir, amount, note }: { title: string; dir: "in" | "out"; amount: number | null; note: string }) {
  return (
    <div className="rounded-lg border border-line bg-white p-3">
      <p className="text-xs text-muted">{title}</p>
      <p className={cn("num mt-1 text-sm font-medium", amount === null ? "text-slate-400" : dir === "in" ? "text-emerald-700" : "text-red-600")}>
        {amount === null ? "—" : `${dir === "in" ? "+" : "−"}${formatPeso(amount)}`}
      </p>
      <p className="mt-0.5 text-xs text-muted">{note}</p>
    </div>
  );
}
