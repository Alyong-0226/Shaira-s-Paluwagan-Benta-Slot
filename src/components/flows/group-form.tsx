"use client";

import { AlertTriangle, Calculator, UsersRound } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { addDays, formatDate, formatPeso, parsePeso, todayISO } from "@/lib/format";
import { useData } from "@/lib/store";
import type { Frequency } from "@/lib/types";
import { Modal } from "@/components/ui/modal";
import { Button, Callout, Field, Input, MoneyInput, Select, Textarea } from "@/components/ui/primitives";

const blank = () => ({
  name: "",
  description: "",
  contribution: "",
  frequency: "weekly" as Frequency,
  startDate: addDays(todayISO(), 7),
});

/**
 * Create Paluwagan Group. There is no member limit: the group starts with 0
 * members, and the payout amount and number of payment periods are
 * recalculated from the member count as members are added or removed.
 */
export function GroupFormModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const data = useData();
  const router = useRouter();
  const [f, setF] = useState(blank);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);

  /* eslint-disable react-hooks/set-state-in-effect -- reset when opened */
  useEffect(() => {
    if (!open || !data) return;
    const s = data.db.settings;
    setF({ ...blank(), frequency: s.defaultFrequency });
    setErrors({});
    setServerError(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);
  /* eslint-enable react-hooks/set-state-in-effect */

  const contribution = parsePeso(f.contribution);

  if (!data) return null;

  const set = (k: keyof ReturnType<typeof blank>) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) =>
    setF((x) => ({ ...x, [k]: e.target.value }));

  function validate() {
    const e: Record<string, string> = {};
    if (f.name.trim().length < 2) e.name = "Enter a group name.";
    else if (data!.db.groups.some((g) => g.name.toLowerCase() === f.name.trim().toLowerCase())) e.name = "A group with this name already exists.";
    if (!contribution) e.contribution = "Enter the contribution amount.";
    if (!f.startDate) e.startDate = "Choose the start date.";
    setErrors(e);
    return !Object.keys(e).length;
  }

  async function save() {
    if (!validate() || !data) return;
    setBusy(true);
    setServerError(null);
    const r = await data.actions.createGroup({
      name: f.name,
      description: f.description,
      contribution: contribution!,
      frequency: f.frequency,
      startDate: f.startDate,
      adminFee: 0,
      graceDays: 0,
    });
    setBusy(false);
    if (r.ok) {
      onClose();
      if (r.id) router.push(`/groups/${r.id}`);
    } else setServerError(r.error);
  }

  const unit = f.frequency === "weekly" ? "week" : "month";

  return (
    <Modal
      open={open}
      onClose={onClose}
      busy={busy}
      icon={UsersRound}
      title="Create Paluwagan Group"
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={busy}>
            Cancel
          </Button>
          <Button onClick={save} loading={busy} loadingText="Creating…">
            Create Paluwagan Group
          </Button>
        </>
      }
    >
      <form
        className="grid gap-4 sm:grid-cols-2"
        onSubmit={(e) => {
          e.preventDefault();
          save();
        }}
      >
        <Field label="Group Name" required error={errors.name} className="sm:col-span-2">
          <Input value={f.name} onChange={set("name")} maxLength={60} placeholder="e.g. Group B" invalid={!!errors.name} data-autofocus />
        </Field>
        <Field label="Contribution Amount" required error={errors.contribution}>
          <MoneyInput value={f.contribution} onChange={set("contribution")} invalid={!!errors.contribution} />
        </Field>
        <Field label="Payment Frequency" required>
          <Select value={f.frequency} onChange={set("frequency")}>
            <option value="weekly">Weekly</option>
            <option value="monthly">Monthly</option>
          </Select>
        </Field>
        <Field label="Start Date" required error={errors.startDate}>
          <Input type="date" value={f.startDate} onChange={set("startDate")} invalid={!!errors.startDate} />
        </Field>
        <Field label="Group Description" className="sm:col-span-2">
          <Textarea value={f.description} onChange={set("description")} maxLength={300} className="min-h-14" />
        </Field>
        <button type="submit" hidden />
      </form>

      <div className="mt-5 rounded-xl border border-line bg-slate-50/60 p-4">
        <p className="mb-3 flex items-center gap-2 text-[13px] font-medium text-ink">
          <Calculator className="size-4 text-primary-700" /> Summary
        </p>
        <dl className="grid grid-cols-2 gap-x-4 gap-y-2.5 text-[13px] sm:grid-cols-3">
          {[
            ["Members", "0"],
            ["Payout Amount", contribution ? `${formatPeso(contribution)} × members` : "—"],
            ["Payment Periods", "1 per member"],
            ["Start Date", f.startDate ? formatDate(f.startDate) : "—"],
            ["Frequency", `Every ${unit}`],
          ].map(([k, v]) => (
            <div key={k}>
              <dt className="text-muted">{k}</dt>
              <dd className="num mt-0.5 font-medium text-ink">{v}</dd>
            </div>
          ))}
        </dl>
      </div>
      {serverError && (
        <Callout tone="error" icon={AlertTriangle} className="mt-4">
          {serverError}
        </Callout>
      )}
    </Modal>
  );
}
