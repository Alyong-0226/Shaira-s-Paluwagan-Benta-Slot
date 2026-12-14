"use client";

import { AlertTriangle, ArrowLeftRight, BadgeCheck, HandCoins, RotateCcw, Tag } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { saleBlockers, takeoverContributions } from "@/lib/domain";
import { centsToInput, formatDate, formatPeso, parsePeso, todayISO } from "@/lib/format";
import { useData } from "@/lib/store";
import type { ID, PaymentMethod, SlotSale } from "@/lib/types";
import { Modal } from "@/components/ui/modal";
import { Avatar, Button, Callout, Checkbox, Field, Input, MoneyInput, Select, Textarea } from "@/components/ui/primitives";
import { PersonPicker } from "./person-picker";

function SlotSummaryBox({ slotId, transferDate }: { slotId: ID; transferDate: string }) {
  const data = useData()!;
  const { idx } = data;
  const s = idx.slot.get(slotId)!;
  const g = idx.group.get(s.groupId)!;
  const po = idx.payoutBySlot.get(slotId)!;
  const takeover = takeoverContributions(idx, slotId, transferDate);
  const takeoverTotal = takeover.reduce((a, c) => a + c.amountDue - (idx.paid.get(c.id) ?? 0), 0);
  return (
    <div className="rounded-xl border border-line bg-slate-50/60 p-4 text-[13px]">
      <p className="text-sm font-medium text-ink">
        {g.name} · position {s.position}
      </p>
      <p className="text-muted">Current holder: {idx.person.get(s.holderId ?? "")?.fullName ?? "—"}</p>
      <dl className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3">
        <div>
          <dt className="text-muted">Payout amount</dt>
          <dd className="num font-medium text-ink">{formatPeso(po.scheduledAmount)}</dd>
        </div>
        <div>
          <dt className="text-muted">Payout date</dt>
          <dd className="font-medium text-ink">{formatDate(po.scheduledDate)}</dd>
        </div>
        <div>
          <dt className="text-muted">Seller still pays</dt>
          <dd className="num font-medium text-ink">
            {takeover.length} period(s) · {formatPeso(takeoverTotal)}
          </dd>
        </div>
      </dl>
      {takeover.length > 0 && (
        <p className="mt-2 text-xs text-muted">Due dates: {takeover.map((c) => formatDate(c.dueDate)).join(", ")}</p>
      )}
    </div>
  );
}

/* ------------------------------------------------------------ Sell slot --- */

/** One form for the whole sale: slot, price, buyer, the buyer's payment and the seller's proceeds. */
export function SellSlotModal({
  open,
  onClose,
  presetSlotId,
  onAddPerson,
}: {
  open: boolean;
  onClose: () => void;
  presetSlotId?: ID;
  onAddPerson?: (onCreated: (id: ID) => void) => void;
}) {
  const data = useData();
  const [slotId, setSlotId] = useState<ID | null>(null);
  const [price, setPrice] = useState("");
  const [buyer, setBuyer] = useState<ID | null>(null);
  const [buyerPaid, setBuyerPaid] = useState(true);
  const [sellerPaid, setSellerPaid] = useState(false);
  const [date, setDate] = useState(todayISO());
  const [method, setMethod] = useState<PaymentMethod>("GCash");
  const [reference, setReference] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  /* eslint-disable react-hooks/set-state-in-effect -- reset when opened */
  useEffect(() => {
    if (!open) return;
    setSlotId(presetSlotId ?? null);
    setPrice("");
    setBuyer(null);
    setBuyerPaid(true);
    setSellerPaid(false);
    setDate(todayISO());
    setReference("");
    setErr(null);
  }, [open, presetSlotId]);
  /* eslint-enable react-hooks/set-state-in-effect */

  const eligible = useMemo(() => {
    if (!data) return [];
    return data.db.slots
      .filter((s) => saleBlockers(data.db, data.idx, s.id).length === 0)
      .sort((a, b) => data.idx.payoutBySlot.get(a.id)!.scheduledDate.localeCompare(data.idx.payoutBySlot.get(b.id)!.scheduledDate));
  }, [data]);

  if (!data) return null;
  const { db, idx, actions } = data;
  const slot = slotId ? idx.slot.get(slotId) : null;
  const blockers = slotId ? saleBlockers(db, idx, slotId) : [];
  const cents = parsePeso(price);
  const po = slotId ? idx.payoutBySlot.get(slotId) : null;
  const priceErr = price && (cents === null || cents <= 0) ? "Enter a valid price." : cents && po && cents > po.scheduledAmount ? "Cannot be more than the payout." : null;
  const paidNow = !!buyer && buyerPaid;
  const ready = !!slotId && blockers.length === 0 && !!cents && !priceErr && (!paidNow || !!date);
  const label = !buyer ? "List as Available" : !buyerPaid ? "Reserve for buyer" : "Sell slot";
  const buyerName = buyer ? idx.person.get(buyer)?.fullName : "";
  const sellerName = slot?.holderId ? idx.person.get(slot.holderId)?.fullName : "";

  async function submit() {
    if (!slotId || !cents) return;
    setBusy(true);
    setErr(null);
    const r = await actions.sellSlot(slotId, {
      price: cents,
      buyerId: buyer,
      buyerPaid: paidNow ? { amount: cents, date, method, reference } : null,
      sellerPaid: paidNow && sellerPaid ? { date, method } : null,
    });
    setBusy(false);
    if (r.ok) onClose();
    else setErr(r.error);
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      busy={busy}
      size="lg"
      icon={Tag}
      title="Sell a Slot"
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={busy}>
            Cancel
          </Button>
          <Button onClick={submit} disabled={!ready} loading={busy} loadingText="Saving…">
            {label}
          </Button>
        </>
      }
    >
      {!slotId ? (
        <Field label="Choose a slot to sell" required>
          {eligible.length === 0 ? (
            <Callout tone="info">No slot can be sold right now.</Callout>
          ) : (
            <div className="scroll-thin max-h-80 overflow-y-auto rounded-lg border border-line">
              {eligible.map((s) => {
                const p = idx.payoutBySlot.get(s.id)!;
                return (
                  <button key={s.id} onClick={() => setSlotId(s.id)} className="flex w-full items-center gap-3 border-b border-line px-3 py-2.5 text-left transition last:border-0 hover:bg-slate-50">
                    <Avatar name={idx.person.get(s.holderId!)!.fullName} size="sm" />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm">{idx.person.get(s.holderId!)!.fullName}</span>
                      <span className="block truncate text-xs text-muted">
                        {idx.group.get(s.groupId)!.name} · position {s.position} · payout {formatDate(p.scheduledDate)}
                      </span>
                    </span>
                    <span className="num text-sm">{formatPeso(p.scheduledAmount)}</span>
                  </button>
                );
              })}
            </div>
          )}
        </Field>
      ) : (
        <div className="space-y-4">
          <SlotSummaryBox slotId={slotId} transferDate={date || todayISO()} />
          {!presetSlotId && (
            <button className="text-[13px] text-primary-700 hover:underline" onClick={() => setSlotId(null)} disabled={busy}>
              Choose a different slot
            </button>
          )}
          {blockers.length > 0 ? (
            <Callout tone="error" icon={AlertTriangle} title="This slot cannot be sold">
              <ul className="list-disc pl-4">
                {blockers.map((b) => (
                  <li key={b}>{b}</li>
                ))}
              </ul>
            </Callout>
          ) : (
            <>
              <Field label="Selling price" required error={priceErr}>
                <MoneyInput value={price} onChange={(e) => setPrice(e.target.value)} invalid={!!priceErr} data-autofocus />
              </Field>
              <Field label="Buyer (leave empty if there is no buyer yet)">
                <PersonPicker value={buyer} onChange={setBuyer} exclude={slot?.holderId ? [slot.holderId] : []} onCreateNew={onAddPerson ? () => onAddPerson(setBuyer) : undefined} />
              </Field>
              {buyer && (
                <div className="space-y-3 rounded-xl border border-line p-4">
                  <Checkbox label={`${buyerName} has paid ${cents ? formatPeso(cents) : "the price"}`} checked={buyerPaid} onChange={(e) => setBuyerPaid(e.target.checked)} />
                  {buyerPaid && (
                    <>
                      <div className="grid gap-4 sm:grid-cols-3">
                        <Field label="Date" required>
                          <Input type="date" value={date} max={todayISO()} onChange={(e) => setDate(e.target.value)} />
                        </Field>
                        <Field label="Method" required>
                          <Select value={method} onChange={(e) => setMethod(e.target.value as PaymentMethod)}>
                            {db.settings.paymentMethods.map((m) => (
                              <option key={m}>{m}</option>
                            ))}
                          </Select>
                        </Field>
                        <Field label="Reference number">
                          <Input value={reference} onChange={(e) => setReference(e.target.value)} maxLength={60} />
                        </Field>
                      </div>
                      <Checkbox label={`I already gave ${sellerName} the ${cents ? formatPeso(cents) : "money"}`} checked={sellerPaid} onChange={(e) => setSellerPaid(e.target.checked)} />
                    </>
                  )}
                </div>
              )}
              {buyer && buyerPaid && (
                <Callout tone="info">
                  {buyerName} receives the payout{po ? ` of ${formatPeso(po.scheduledAmount)} on ${formatDate(po.scheduledDate)}` : ""}. {sellerName} keeps paying the contributions.
                </Callout>
              )}
            </>
          )}
          {err && (
            <Callout tone="error" icon={AlertTriangle}>
              {err}
            </Callout>
          )}
        </div>
      )}
    </Modal>
  );
}

/* ---------------------------------------------------------- Finish sale --- */

/** For a slot listed earlier: pick the buyer and, if they paid, record it in the same form. */
export function FinishSaleModal({ sale, onClose, onAddPerson }: { sale: SlotSale | null; onClose: () => void; onAddPerson: (onCreated: (id: ID) => void) => void }) {
  const data = useData();
  const [buyer, setBuyer] = useState<ID | null>(null);
  const [buyerPaid, setBuyerPaid] = useState(true);
  const [sellerPaid, setSellerPaid] = useState(false);
  const [date, setDate] = useState(todayISO());
  const [method, setMethod] = useState<PaymentMethod>("GCash");
  const [reference, setReference] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  /* eslint-disable react-hooks/set-state-in-effect -- reset when opened */
  useEffect(() => {
    if (!sale) return;
    setBuyer(sale.buyerId);
    setBuyerPaid(true);
    setSellerPaid(false);
    setDate(todayISO());
    setReference("");
    setErr(null);
  }, [sale]);
  /* eslint-enable react-hooks/set-state-in-effect */

  if (!data || !sale) return <Modal open={false} onClose={onClose} title="" />;
  const { idx, actions } = data;
  const buyerName = buyer ? idx.person.get(buyer)?.fullName : "";
  const sellerName = idx.person.get(sale.sellerId)?.fullName;
  const po = idx.payoutBySlot.get(sale.slotId);
  const blockers = saleBlockers(data.db, idx, sale.slotId, sale.id);
  const reserved = sale.status === "Reserved";
  const ready = !!buyer && (!buyerPaid || !!date) && blockers.length === 0 && (buyerPaid || !reserved);

  async function submit() {
    if (!buyer) return;
    setBusy(true);
    setErr(null);
    const r = await actions.completeSale(sale!.id, {
      buyerId: buyer,
      buyerPaid: buyerPaid ? { amount: sale!.price, date, method, reference } : null,
      sellerPaid: buyerPaid && sellerPaid ? { date, method } : null,
    });
    setBusy(false);
    if (r.ok) onClose();
    else setErr(r.error);
  }

  return (
    <Modal
      open={!!sale}
      onClose={onClose}
      busy={busy}
      size="lg"
      icon={ArrowLeftRight}
      title={reserved ? "Record buyer payment" : "Add buyer"}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={busy}>
            Cancel
          </Button>
          <Button onClick={submit} disabled={!ready} loading={busy} loadingText="Saving…">
            {buyerPaid ? "Sell slot" : "Reserve for buyer"}
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <SlotSummaryBox slotId={sale.slotId} transferDate={date || todayISO()} />
        {blockers.length > 0 && (
          <Callout tone="error" icon={AlertTriangle} title="This slot cannot be sold">
            {blockers.join(" ")}
          </Callout>
        )}
        {reserved ? (
          <p className="text-sm">
            Buyer: <strong>{buyerName}</strong> · price <strong>{formatPeso(sale.price)}</strong>
          </p>
        ) : (
          <Field label="Buyer" required>
            <PersonPicker value={buyer} onChange={setBuyer} exclude={[sale.sellerId]} onCreateNew={() => onAddPerson(setBuyer)} />
          </Field>
        )}
        {buyer && (
          <div className="space-y-3 rounded-xl border border-line p-4">
            {!reserved && <Checkbox label={`${buyerName} has paid ${formatPeso(sale.price)}`} checked={buyerPaid} onChange={(e) => setBuyerPaid(e.target.checked)} />}
            {buyerPaid && (
              <>
                <div className="grid gap-4 sm:grid-cols-3">
                  <Field label="Date" required>
                    <Input type="date" value={date} max={todayISO()} onChange={(e) => setDate(e.target.value)} />
                  </Field>
                  <Field label="Method" required>
                    <Select value={method} onChange={(e) => setMethod(e.target.value as PaymentMethod)}>
                      {data.db.settings.paymentMethods.map((m) => (
                        <option key={m}>{m}</option>
                      ))}
                    </Select>
                  </Field>
                  <Field label="Reference number">
                    <Input value={reference} onChange={(e) => setReference(e.target.value)} maxLength={60} />
                  </Field>
                </div>
                <Checkbox label={`I already gave ${sellerName} the ${formatPeso(sale.price)}`} checked={sellerPaid} onChange={(e) => setSellerPaid(e.target.checked)} />
              </>
            )}
          </div>
        )}
        {buyer && buyerPaid && (
          <Callout tone="info">
            {buyerName} receives the payout{po ? ` of ${formatPeso(po.scheduledAmount)} on ${formatDate(po.scheduledDate)}` : ""}. {sellerName} keeps paying the contributions.
          </Callout>
        )}
        {err && (
          <Callout tone="error" icon={AlertTriangle}>
            {err}
          </Callout>
        )}
      </div>
    </Modal>
  );
}

/* ---------------------------------------------------------- Seller paid --- */

export function SellerPaidModal({ sale, onClose }: { sale: SlotSale | null; onClose: () => void }) {
  const data = useData();
  const [date, setDate] = useState(todayISO());
  const [method, setMethod] = useState<PaymentMethod>("GCash");
  const [reference, setReference] = useState("");
  const [busy, setBusy] = useState(false);
  /* eslint-disable react-hooks/set-state-in-effect */
  useEffect(() => {
    setDate(todayISO());
    setReference("");
  }, [sale?.id]);
  /* eslint-enable react-hooks/set-state-in-effect */
  if (!data) return null;
  const seller = sale ? data.idx.person.get(sale.sellerId) : null;
  return (
    <Modal
      open={!!sale}
      onClose={onClose}
      busy={busy}
      icon={HandCoins}
      title="Mark Seller Paid"
      description={sale ? `You gave ${formatPeso(sale.price)} to ${seller?.fullName}.` : undefined}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={busy}>
            Cancel
          </Button>
          <Button
            icon={BadgeCheck}
            loading={busy}
            loadingText="Saving…"
            onClick={async () => {
              setBusy(true);
              const r = await data.actions.markSellerPaid(sale!.id, { date, method, reference });
              setBusy(false);
              if (r.ok) onClose();
            }}
          >
            Mark Seller Paid
          </Button>
        </>
      }
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Date sent" required>
          <Input type="date" value={date} max={todayISO()} onChange={(e) => setDate(e.target.value)} />
        </Field>
        <Field label="Method" required>
          <Select value={method} onChange={(e) => setMethod(e.target.value as PaymentMethod)}>
            {data.db.settings.paymentMethods.map((m) => (
              <option key={m}>{m}</option>
            ))}
          </Select>
        </Field>
        <Field label="Reference number" className="sm:col-span-2">
          <Input value={reference} onChange={(e) => setReference(e.target.value)} maxLength={60} />
        </Field>
      </div>
    </Modal>
  );
}

/* ------------------------------------------------------ Reverse transfer --- */

/** Undo a sale: refund the buyer, take back the seller's proceeds, return the slot. Amounts are filled in for you. */
export function ReverseModal({ sale, onClose }: { sale: SlotSale | null; onClose: () => void }) {
  const data = useData();
  const [reason, setReason] = useState("");
  const [refund, setRefund] = useState("");
  const [repaid, setRepaid] = useState("0");
  const [editAmounts, setEditAmounts] = useState(false);
  const [date, setDate] = useState(todayISO());
  const [method, setMethod] = useState<PaymentMethod>("GCash");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  // 5-second countdown before the Reverse button can be clicked
  const [left, setLeft] = useState(0);
  useEffect(() => {
    if (!sale) return;
    const t = setInterval(() => setLeft((n) => (n > 0 ? n - 1 : 0)), 1000);
    return () => clearInterval(t);
  }, [sale]);
  /* eslint-disable react-hooks/set-state-in-effect */
  useEffect(() => {
    if (!sale) return;
    setReason("");
    setRefund(centsToInput(sale.price));
    setRepaid(sale.sellerPaid ? centsToInput(sale.price) : "0");
    setEditAmounts(false);
    setDate(todayISO());
    setErr(null);
    setLeft(5);
  }, [sale]);
  /* eslint-enable react-hooks/set-state-in-effect */
  if (!data) return null;
  const refundC = parsePeso(refund);
  const repaidC = parsePeso(repaid || "0");
  const valid = reason.trim().length >= 5 && refundC !== null && repaidC !== null && !!date;
  const buyer = sale ? data.idx.person.get(sale.buyerId ?? "")?.fullName : "";
  const seller = sale ? data.idx.person.get(sale.sellerId)?.fullName : "";
  return (
    <Modal
      open={!!sale}
      onClose={onClose}
      busy={busy}
      size="lg"
      icon={RotateCcw}
      tone="danger"
      title="Reverse Transfer"
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={busy}>
            Cancel
          </Button>
          <Button
            variant="danger"
            loading={busy}
            loadingText="Reversing…"
            disabled={!valid || left > 0}
            onClick={async () => {
              setBusy(true);
              setErr(null);
              const r = await data.actions.reverseTransfer(sale!.id, { reason, refund: refundC!, repaid: repaidC!, date, method });
              setBusy(false);
              if (r.ok) onClose();
              else setErr(r.error);
            }}
          >
            {left > 0 ? `Reverse transfer (${left}s)` : "Reverse transfer"}
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <Callout tone="error" icon={AlertTriangle}>
          {buyer} gets back {formatPeso(refundC ?? 0)}
          {(repaidC ?? 0) > 0 ? `, ${seller} returns ${formatPeso(repaidC ?? 0)}` : ""}, and the slot goes back to {seller}.
          {!editAmounts && (
            <>
              {" "}
              <button className="font-medium underline" onClick={() => setEditAmounts(true)}>
                Change amounts
              </button>
            </>
          )}
        </Callout>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Reason" required className="sm:col-span-2">
            <Textarea value={reason} onChange={(e) => setReason(e.target.value)} maxLength={300} data-autofocus />
          </Field>
          {editAmounts && (
            <>
              <Field label="Refund to buyer" required>
                <MoneyInput value={refund} onChange={(e) => setRefund(e.target.value)} />
              </Field>
              <Field label="Returned by seller" required>
                <MoneyInput value={repaid} onChange={(e) => setRepaid(e.target.value)} />
              </Field>
            </>
          )}
          <Field label="Date" required>
            <Input type="date" value={date} max={todayISO()} onChange={(e) => setDate(e.target.value)} />
          </Field>
          <Field label="Method" required>
            <Select value={method} onChange={(e) => setMethod(e.target.value as PaymentMethod)}>
              {data.db.settings.paymentMethods.map((m) => (
                <option key={m}>{m}</option>
              ))}
            </Select>
          </Field>
        </div>
        {err && (
          <Callout tone="error" icon={AlertTriangle}>
            {err}
          </Callout>
        )}
      </div>
    </Modal>
  );
}
