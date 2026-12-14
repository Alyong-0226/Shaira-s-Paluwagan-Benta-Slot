"use client";

import { AlertTriangle, BadgeCheck, CheckCircle2 } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { remainingOn } from "@/lib/domain";
import { centsToInput, formatDate, formatDateShort, formatPeso, parsePeso, todayISO } from "@/lib/format";
import { useData } from "@/lib/store";
import type { ID, PaymentMethod } from "@/lib/types";
import { Modal } from "@/components/ui/modal";
import { Avatar, Button, Callout, Field, Input, MoneyInput, Select, Textarea } from "@/components/ui/primitives";
import { PersonPicker } from "./person-picker";

interface Done {
  personId: ID;
  amount: number;
  label: string;
  paid: number;
  balance: number;
}

/**
 * Payment approval, one step. Members send proof through Messenger; once the admin
 * sees the money in her account she enters it here and clicks "Approve Payment".
 * The period becomes Paid at once. There is no queue and no rejected status.
 */
export function ApprovePaymentForm({
  presetPersonId,
  presetContributionId,
  onApproved,
  onCancel,
  onAddPerson,
  autoFocus,
}: {
  presetPersonId?: ID;
  presetContributionId?: ID;
  onApproved?: () => void;
  onCancel?: () => void;
  onAddPerson?: () => void;
  autoFocus?: boolean;
}) {
  const data = useData();
  const [personId, setPersonId] = useState<ID | null>(presetPersonId ?? null);
  const [slotId, setSlotId] = useState<ID | "">("");
  const [contributionId, setContributionId] = useState<ID | "">("");
  const [amount, setAmount] = useState("");
  const [date, setDate] = useState(todayISO());
  const [method, setMethod] = useState<PaymentMethod>(data?.db.settings.paymentMethods[0] ?? "GCash");
  const [reference, setReference] = useState("");
  const [notes, setNotes] = useState("");
  const [busy, setBusy] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [serverError, setServerError] = useState<string | null>(null);
  const [duplicate, setDuplicate] = useState<string | null>(null);
  const [done, setDone] = useState<Done | null>(null);

  // preset from a row ("Approve" on an overdue line) or a profile
  /* eslint-disable react-hooks/set-state-in-effect -- follow the preset */
  useEffect(() => {
    if (!data) return;
    setPersonId(presetPersonId ?? null);
    const c = presetContributionId ? data.db.contributions.find((x) => x.id === presetContributionId) : undefined;
    setSlotId(c?.slotId ?? "");
    setContributionId(c?.id ?? "");
    setDuplicate(null);
    setServerError(null);
    setErrors({});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [presetPersonId, presetContributionId]);
  /* eslint-enable react-hooks/set-state-in-effect */

  // the member's groups (one entry per position) that still have unpaid periods
  const slots = useMemo(() => {
    if (!data || !personId) return [];
    const bySlot = new Map<ID, number>();
    for (const c of data.db.contributions) {
      if (c.payerId !== personId || data.idx.cStatus.get(c.id) === "Paid") continue;
      bySlot.set(c.slotId, (bySlot.get(c.slotId) ?? 0) + 1);
    }
    return [...bySlot.entries()]
      .map(([id, n]) => ({ s: data.idx.slot.get(id)!, n }))
      .sort((a, b) => data.idx.group.get(a.s.groupId)!.name.localeCompare(data.idx.group.get(b.s.groupId)!.name) || a.s.position - b.s.position);
  }, [data, personId]);

  const periods = useMemo(() => {
    if (!data || !personId || !slotId) return [];
    return (data.idx.contributionsBySlot.get(slotId) ?? [])
      .filter((c) => c.payerId === personId && data.idx.cStatus.get(c.id) !== "Paid")
      .sort((a, b) => a.period - b.period);
  }, [data, personId, slotId]);

  // pick the only group automatically, and the oldest unpaid period
  /* eslint-disable react-hooks/set-state-in-effect */
  useEffect(() => {
    if (slots.length === 1 && !slotId) setSlotId(slots[0].s.id);
  }, [slots, slotId]);
  useEffect(() => {
    if (slotId && !periods.some((c) => c.id === contributionId)) setContributionId(periods[0]?.id ?? "");
  }, [slotId, periods, contributionId]);
  /* eslint-enable react-hooks/set-state-in-effect */

  const contribution = periods.find((c) => c.id === contributionId);
  const owed = data && contribution ? remainingOn(data.idx, contribution) : 0;

  // amount follows the chosen period
  /* eslint-disable react-hooks/set-state-in-effect */
  useEffect(() => {
    setAmount(owed ? centsToInput(owed) : "");
  }, [contributionId, owed]);
  /* eslint-enable react-hooks/set-state-in-effect */

  if (!data) return null;
  const { db, idx, actions } = data;
  const person = personId ? idx.person.get(personId) : null;
  const cents = parsePeso(amount);

  function validate() {
    const e: Record<string, string> = {};
    if (!personId) e.person = "Search and choose the member who paid.";
    else if (!slotId) e.slot = "Choose the Paluwagan group.";
    else if (!contribution) e.period = "Choose the contribution period.";
    if (cents === null || cents <= 0) e.amount = "Enter the amount received, e.g. 1000 or 1,000.00.";
    else if (contribution && cents > owed) e.amount = `More than this period's balance (${formatPeso(owed)}).`;
    else if (contribution && cents < owed && !db.settings.allowPartial) e.amount = `Enter the full ${formatPeso(owed)} for this period.`;
    if (!date) e.date = "Enter the date received.";
    else if (date > todayISO()) e.date = "The date cannot be in the future.";
    setErrors(e);
    return Object.keys(e).length === 0;
  }

  function reset() {
    setPersonId(null);
    setSlotId("");
    setContributionId("");
    setReference("");
    setNotes("");
    setDate(todayISO());
    setDuplicate(null);
    setServerError(null);
    setErrors({});
  }

  async function approve(allowDuplicate = false) {
    if (!validate() || !personId || !contribution || cents === null) return;
    setBusy(true);
    setServerError(null);
    const label = `${idx.group.get(contribution.groupId)!.name} · period ${contribution.period}`;
    const r = await actions.recordPayment({ personId, contributionIds: [contribution.id], amount: cents, date, method, reference, notes, allowDuplicate });
    setBusy(false);
    if (r.ok) {
      setDone({ personId, amount: cents, label, paid: 0, balance: 0 });
      reset();
      onApproved?.();
    } else if (r.code === "duplicate") setDuplicate(r.error);
    else setServerError(r.error);
  }

  // live totals for the success message (read after the store updates)
  const doneSummary = done ? idx.personSummary.get(done.personId) : null;

  return (
    <div className="space-y-4">
      {done && doneSummary && (
        <Callout tone="success" icon={CheckCircle2} title="Payment approved">
          {formatPeso(done.amount)} from {idx.person.get(done.personId)?.fullName} for {done.label} is now <strong>Paid</strong>. Total paid {formatPeso(doneSummary.paid)}, remaining balance{" "}
          {formatPeso(doneSummary.balance)}.
          <button type="button" className="ml-1 text-primary-700 underline" onClick={() => setDone(null)}>
            Dismiss
          </button>
        </Callout>
      )}

      <Field label="Member" required error={errors.person} hint="Search by name.">
        {person ? (
          <div className="flex items-center gap-3 rounded-lg border border-line px-3 py-2.5">
            <Avatar name={person.fullName} size="sm" />
            <span className="min-w-0 flex-1 truncate text-sm">{person.fullName}</span>
            <Button variant="ghost" size="sm" onClick={() => { setPersonId(null); setSlotId(""); setContributionId(""); }}>
              Change
            </Button>
          </div>
        ) : (
          <PersonPicker
            value={personId}
            onChange={(id) => {
              setPersonId(id);
              setSlotId("");
              setContributionId("");
              setDone(null);
            }}
            showBalance
            filter={(id) => db.contributions.some((c) => c.payerId === id)}
            onCreateNew={onAddPerson}
            autoFocus={autoFocus}
          />
        )}
      </Field>

      {person && slots.length === 0 && (
        <Callout tone="success" icon={CheckCircle2} title="Nothing to approve">
          {person.fullName} has no unpaid contributions.
        </Callout>
      )}

      {person && slots.length > 0 && (
        <>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Paluwagan Group" required error={errors.slot}>
              <Select value={slotId} onChange={(e) => { setSlotId(e.target.value); setContributionId(""); }} invalid={!!errors.slot} aria-label="Paluwagan Group">
                <option value="">Choose a group…</option>
                {slots.map(({ s, n }) => (
                  <option key={s.id} value={s.id}>
                    {idx.group.get(s.groupId)!.name} · position {s.position} ({n} unpaid)
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Contribution Period" required error={errors.period}>
              <Select value={contributionId} onChange={(e) => setContributionId(e.target.value)} disabled={!slotId} invalid={!!errors.period} aria-label="Contribution Period">
                {!slotId && <option value="">Choose the group first</option>}
                {periods.map((c) => (
                  <option key={c.id} value={c.id}>
                    Period {c.period} · due {formatDateShort(c.dueDate)} · {idx.cStatus.get(c.id)}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Amount" required error={errors.amount} hint={contribution ? `Due for this period: ${formatPeso(owed)} · ${formatDate(contribution.dueDate)}` : undefined}>
              <MoneyInput value={amount} onChange={(e) => setAmount(e.target.value)} invalid={!!errors.amount} />
            </Field>
            <Field label="Date" required error={errors.date} hint="When the money reached your account.">
              <Input type="date" value={date} max={todayISO()} onChange={(e) => setDate(e.target.value)} invalid={!!errors.date} />
            </Field>
            <Field label="Payment Method" required>
              <Select value={method} onChange={(e) => setMethod(e.target.value as PaymentMethod)} aria-label="Payment Method">
                {db.settings.paymentMethods.map((m) => (
                  <option key={m}>{m}</option>
                ))}
              </Select>
            </Field>
            <Field label="Reference Number" hint="GCash or bank reference.">
              <Input value={reference} onChange={(e) => setReference(e.target.value)} placeholder="e.g. 1012 345 678" maxLength={60} />
            </Field>
            <Field label="Notes" className="sm:col-span-2">
              <Textarea value={notes} onChange={(e) => setNotes(e.target.value)} maxLength={300} className="min-h-12" />
            </Field>
          </div>

          {duplicate && (
            <Callout tone="warning" icon={AlertTriangle} title="Possible duplicate payment">
              {duplicate} Only choose “Approve anyway” if you have confirmed that both payments really arrived.
            </Callout>
          )}
          {serverError && (
            <Callout tone="error" icon={AlertTriangle} title="Payment not approved">
              {serverError}
            </Callout>
          )}

          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            {onCancel && (
              <Button variant="secondary" onClick={onCancel} disabled={busy}>
                Cancel
              </Button>
            )}
            {duplicate ? (
              <Button variant="danger" onClick={() => approve(true)} loading={busy} loadingText="Approving…">
                Approve anyway
              </Button>
            ) : (
              <Button icon={BadgeCheck} onClick={() => approve(false)} loading={busy} loadingText="Approving…">
                Approve Payment
              </Button>
            )}
          </div>
        </>
      )}
    </div>
  );
}

/** "Approve Payment" from the top bar, dashboard, group or member page. */
export function RecordPaymentModal({ open, onClose, presetPersonId, onAddPerson }: { open: boolean; onClose: () => void; presetPersonId?: ID; onAddPerson: () => void }) {
  return (
    <Modal open={open} onClose={onClose} size="lg" icon={BadgeCheck} title="Approve Payment" description="Enter a payment you have already seen in your account. Nothing is uploaded.">
      {open && <ApprovePaymentForm presetPersonId={presetPersonId} onApproved={onClose} onCancel={onClose} onAddPerson={onAddPerson} autoFocus />}
    </Modal>
  );
}
