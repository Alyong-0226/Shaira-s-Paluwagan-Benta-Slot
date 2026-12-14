"use client";

import { AlertTriangle, ChevronDown, UserPlus, UserPen } from "lucide-react";
import { useEffect, useState } from "react";
import { todayISO } from "@/lib/format";
import { useData } from "@/lib/store";
import type { ID, Person } from "@/lib/types";
import { Modal } from "@/components/ui/modal";
import { Button, Callout, Field, Input, Textarea } from "@/components/ui/primitives";
import { MembershipFields, type MembershipValue } from "./membership-fields";

const EMPTY_JOIN: MembershipValue = { groupId: "", joinedAt: "" };

export function PersonFormModal({ open, onClose, person, onCreated }: { open: boolean; onClose: () => void; person?: Person; onCreated?: (id: ID) => void }) {
  const data = useData();
  const [f, setF] = useState({ fullName: "", contactNumber: "", messengerName: "", address: "", notes: "" });
  const [join, setJoin] = useState<MembershipValue>(EMPTY_JOIN);
  const [more, setMore] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);

  /* eslint-disable react-hooks/set-state-in-effect -- reset when opened */
  useEffect(() => {
    if (!open) return;
    setF({
      fullName: person?.fullName ?? "",
      contactNumber: person?.contactNumber ?? "",
      messengerName: person?.messengerName ?? "",
      address: person?.address ?? "",
      notes: person?.notes ?? "",
    });
    setJoin({ ...EMPTY_JOIN, joinedAt: todayISO() });
    setMore(!!(person?.messengerName || person?.address || person?.notes));
    setErrors({});
    setServerError(null);
  }, [open, person]);
  /* eslint-enable react-hooks/set-state-in-effect */

  if (!data) return null;
  const dupe =
    f.fullName.trim().length > 2 &&
    data.db.people.find((p) => p.id !== person?.id && p.fullName.toLowerCase() === f.fullName.trim().toLowerCase());

  function validate() {
    const e: Record<string, string> = {};
    if (f.fullName.trim().length < 2) e.fullName = "Enter the full name.";
    if (f.contactNumber.trim() && !/^(\+?63|0)9\d{2}[\s-]?\d{3}[\s-]?\d{4}$/.test(f.contactNumber.trim()))
      e.contactNumber = "Use a PH mobile number, e.g. 0917 123 4567.";
    if (!person && join.groupId) {
      if (!join.joinedAt) e.joinedAt = "Enter the date joined.";
      else if (join.joinedAt > todayISO()) e.joinedAt = "Cannot be in the future.";
    }
    setErrors(e);
    return !Object.keys(e).length;
  }

  async function save() {
    if (!validate() || !data) return;
    setBusy(true);
    setServerError(null);
    const r = person
      ? await data.actions.editPerson(person.id, f)
      : await data.actions.addPerson(f, join.groupId ? { groupId: join.groupId, joinedAt: join.joinedAt } : undefined);
    setBusy(false);
    if (r.ok) {
      onClose();
      if (!person && r.id) onCreated?.(r.id);
    } else setServerError(r.error);
  }

  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setF((x) => ({ ...x, [k]: e.target.value }));
  const setName = (e: React.ChangeEvent<HTMLInputElement>) => {
    const v = e.target.value;
    setF((x) => ({ ...x, fullName: v }));
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      busy={busy}
      icon={person ? UserPen : UserPlus}
      size="lg"
      title={person ? "Edit member" : "Add Member"}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={busy}>
            Cancel
          </Button>
          <Button onClick={save} loading={busy} loadingText="Saving…">
            {person ? "Save changes" : "Add Member"}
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
        <Field label="Member's Full Name" required error={errors.fullName} className="sm:col-span-2">
          <Input value={f.fullName} onChange={setName} maxLength={80} autoComplete="off" invalid={!!errors.fullName} data-autofocus />
        </Field>
        <Field label="Contact Number" required={false} error={errors.contactNumber}>
          <Input type="tel" inputMode="tel" value={f.contactNumber} onChange={set("contactNumber")} placeholder="0917 123 4567" maxLength={20} invalid={!!errors.contactNumber} />
        </Field>

        {!person && (
          <div className="sm:col-span-2 rounded-xl border border-line bg-slate-50/50 p-3 sm:p-4">
            <p className="mb-3 text-[13px] font-semibold text-ink">Paluwagan group</p>
            <MembershipFields value={join} onChange={setJoin} errors={errors} allowNone />
          </div>
        )}

        <div className="sm:col-span-2">
          <button type="button" onClick={() => setMore((x) => !x)} className="inline-flex items-center gap-1 text-[13px] font-medium text-primary-700 hover:underline" aria-expanded={more}>
            <ChevronDown className={`size-4 transition-transform ${more ? "rotate-180" : ""}`} /> Messenger name, address and notes (optional)
          </button>
        </div>
        {more && (
          <>
            <Field label="Messenger name">
              <Input value={f.messengerName} onChange={set("messengerName")} maxLength={80} />
            </Field>
            <Field label="Address">
              <Input value={f.address} onChange={set("address")} maxLength={160} />
            </Field>
            <Field label="Notes" className="sm:col-span-2">
              <Textarea value={f.notes} onChange={set("notes")} maxLength={500} />
            </Field>
          </>
        )}
        {dupe && (
          <Callout tone="warning" icon={AlertTriangle} className="sm:col-span-2" title="Possible duplicate">
            {dupe.fullName} is already a member record. Saving will create a second record and raise a warning.
          </Callout>
        )}
        {serverError && (
          <Callout tone="error" icon={AlertTriangle} className="sm:col-span-2">
            {serverError}
          </Callout>
        )}
        <button type="submit" hidden />
      </form>
    </Modal>
  );
}
