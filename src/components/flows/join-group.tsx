"use client";

import { AlertTriangle, UsersRound } from "lucide-react";
import { useEffect, useState } from "react";
import { todayISO } from "@/lib/format";
import { useData } from "@/lib/store";
import type { ID } from "@/lib/types";
import { Modal } from "@/components/ui/modal";
import { Button, Callout } from "@/components/ui/primitives";
import { MembershipFields, type MembershipValue } from "./membership-fields";

/** "Add to Another Group": same group / date joined / payout position fields as Add Member. */
export function JoinGroupModal({ open, onClose, personId }: { open: boolean; onClose: () => void; personId?: ID }) {
  const data = useData();
  const [v, setV] = useState<MembershipValue>({ groupId: "", joinedAt: "" });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);

  /* eslint-disable react-hooks/set-state-in-effect -- reset when opened */
  useEffect(() => {
    if (!open) return;
    setV({ groupId: "", joinedAt: todayISO() });
    setErrors({});
    setServerError(null);
  }, [open]);
  /* eslint-enable react-hooks/set-state-in-effect */

  if (!data || !personId) return null;

  async function save() {
    if (!data || !personId) return;
    const e: Record<string, string> = {};
    if (!v.groupId) e.groupId = "Choose a Paluwagan group.";
    if (!v.joinedAt) e.joinedAt = "Enter the date joined.";
    else if (v.joinedAt > todayISO()) e.joinedAt = "Cannot be in the future.";
    setErrors(e);
    if (Object.keys(e).length) return;
    setBusy(true);
    setServerError(null);
    const r = await data.actions.assignSlot(v.groupId, personId, v.joinedAt);
    setBusy(false);
    if (r.ok) onClose();
    else setServerError(r.error);
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      busy={busy}
      size="lg"
      icon={UsersRound}
      title="Add to a Group"
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={busy}>
            Cancel
          </Button>
          <Button onClick={save} loading={busy} loadingText="Saving…">
            Add to group
          </Button>
        </>
      }
    >
      <MembershipFields value={v} onChange={setV} errors={errors} personId={personId} />
      {serverError && (
        <Callout tone="error" icon={AlertTriangle} className="mt-4">
          {serverError}
        </Callout>
      )}
    </Modal>
  );
}
