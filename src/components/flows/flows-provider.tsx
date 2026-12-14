"use client";

import { createContext, useCallback, useContext, useMemo, useState } from "react";
import type { ID, Person } from "@/lib/types";
import { SellSlotModal } from "./benta";
import { GroupFormModal } from "./group-form";
import { JoinGroupModal } from "./join-group";
import { PersonFormModal } from "./person-form";
import { RecordPaymentModal } from "./record-payment";
import { ReleasePayoutModal } from "./release-payout";

interface Flows {
  recordPayment: (personId?: ID) => void;
  addPerson: (onCreated?: (id: ID) => void) => void;
  editPerson: (p: Person) => void;
  /** "Add to a Group" on a member's record */
  joinGroup: (personId: ID) => void;
  newGroup: () => void;
  releasePayout: (payoutId?: ID) => void;
  sellSlot: (slotId?: ID) => void;
}

const Ctx = createContext<Flows | null>(null);

/** Quick actions from the blueprint, reachable from anywhere (dashboard, profile, group page, top bar). */
export function FlowsProvider({ children }: { children: React.ReactNode }) {
  const [pay, setPay] = useState<{ open: boolean; personId?: ID }>({ open: false });
  const [person, setPerson] = useState<{ open: boolean; person?: Person; onCreated?: (id: ID) => void }>({ open: false });
  const [group, setGroup] = useState(false);
  const [join, setJoin] = useState<{ open: boolean; personId?: ID }>({ open: false });
  const [release, setRelease] = useState<{ open: boolean; payoutId?: ID }>({ open: false });
  const [sell, setSell] = useState<{ open: boolean; slotId?: ID }>({ open: false });

  const addPerson = useCallback((onCreated?: (id: ID) => void) => setPerson({ open: true, onCreated }), []);

  const api = useMemo<Flows>(
    () => ({
      recordPayment: (personId) => setPay({ open: true, personId }),
      addPerson,
      editPerson: (p) => setPerson({ open: true, person: p }),
      joinGroup: (personId) => setJoin({ open: true, personId }),
      newGroup: () => setGroup(true),
      releasePayout: (payoutId) => setRelease({ open: true, payoutId }),
      sellSlot: (slotId) => setSell({ open: true, slotId }),
    }),
    [addPerson]
  );

  return (
    <Ctx.Provider value={api}>
      {children}
      <RecordPaymentModal
        open={pay.open}
        presetPersonId={pay.personId}
        onClose={() => setPay((p) => ({ ...p, open: false }))}
        onAddPerson={() => addPerson()}
      />
      <PersonFormModal open={person.open} person={person.person} onCreated={person.onCreated} onClose={() => setPerson((p) => ({ ...p, open: false }))} />
      <GroupFormModal open={group} onClose={() => setGroup(false)} />
      <JoinGroupModal open={join.open} personId={join.personId} onClose={() => setJoin((j) => ({ ...j, open: false }))} />
      <ReleasePayoutModal open={release.open} presetPayoutId={release.payoutId} onClose={() => setRelease((r) => ({ ...r, open: false }))} />
      <SellSlotModal open={sell.open} presetSlotId={sell.slotId} onClose={() => setSell((s) => ({ ...s, open: false }))} onAddPerson={(cb) => addPerson(cb)} />
    </Ctx.Provider>
  );
}

export function useFlows() {
  const c = useContext(Ctx);
  if (!c) throw new Error("useFlows must be used inside FlowsProvider");
  return c;
}
