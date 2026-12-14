"use client";

import { CalendarDays } from "lucide-react";
import { useState } from "react";
import { calcGroup } from "@/lib/domain";
import { formatDate, formatDateShort, formatPeso } from "@/lib/format";
import { useData } from "@/lib/store";
import type { ID, ISODate } from "@/lib/types";
import { Callout, Field, Input, Select } from "@/components/ui/primitives";

export interface MembershipValue {
  groupId: ID | "";
  joinedAt: ISODate;
}

/**
 * Paluwagan Group, Date Joined and Payout Position, plus the read-only
 * Contribution Amount and Payment Schedule taken from the chosen group.
 * Used by Add Member and by "Add to Another Group".
 */
export function MembershipFields({
  value,
  onChange,
  errors = {},
  personId,
  allowNone = false,
}: {
  value: MembershipValue;
  onChange: (v: MembershipValue) => void;
  errors?: Partial<Record<"groupId" | "joinedAt", string>>;
  /** the member being added to another group: groups they are already in are marked */
  personId?: ID;
  /** Add Member may leave the group empty (e.g. a buyer-only record) */
  allowNone?: boolean;
}) {
  const data = useData();
  const [showDates, setShowDates] = useState(false);
  if (!data) return null;
  const { db, idx } = data;

  const options = db.groups
    .filter((g) => !g.archived)
    .map((g) => {
      const st = idx.groupStatus.get(g.id)!;
      const already = !!personId && db.slots.some((s) => s.groupId === g.id && s.holderId === personId);
      const reason = st === "Completed" || st === "Full" ? st : null;
      return { g, st, already, reason };
    })
    .sort((a, b) => Number(!!a.reason) - Number(!!b.reason) || a.g.name.localeCompare(b.g.name));

  const g = value.groupId ? idx.group.get(value.groupId) : undefined;
  // figures once this member joins: one more member, one more period
  const calc = g ? calcGroup({ ...g, slotCount: g.slotCount + 1, dueDates: undefined, payoutDates: undefined, payoutAmount: undefined }) : null;
  const already = options.find((o) => o.g.id === value.groupId)?.already;

  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <Field label="Paluwagan Group" required={!allowNone} error={errors.groupId} className="sm:col-span-2">
        <Select
          value={value.groupId}
          onChange={(e) => onChange({ ...value, groupId: e.target.value })}
          invalid={!!errors.groupId}
          aria-label="Paluwagan Group"
        >
          <option value="">{allowNone ? "No group yet" : "Choose a group…"}</option>
          {options.map((o) => (
            <option key={o.g.id} value={o.g.id} disabled={!!o.reason}>
              {o.g.name} · {formatPeso(o.g.contribution)} {o.g.frequency === "weekly" ? "weekly" : "monthly"}
              {o.reason ? ` (${o.reason})` : ` · ${o.g.slotCount} member${o.g.slotCount === 1 ? "" : "s"}`}
            </option>
          ))}
        </Select>
      </Field>

      {g && calc && (
        <>
          <Field label="Contribution Amount" calculated>
            <Input value={formatPeso(g.contribution)} readOnly tabIndex={-1} className="num bg-slate-50 text-ink" aria-readonly />
          </Field>
          <Field label="Payment Schedule" calculated>
            <Input
              value={`${g.frequency === "weekly" ? "Weekly" : "Monthly"} · ${formatDateShort(calc.dueDates[0])} – ${formatDate(calc.endDate)}`}
              readOnly
              tabIndex={-1}
              className="bg-slate-50 text-ink"
              aria-readonly
            />
          </Field>
          <div className="sm:col-span-2 -mt-2">
            <button type="button" onClick={() => setShowDates((x) => !x)} className="inline-flex items-center gap-1.5 text-[13px] text-primary-700 hover:underline">
              <CalendarDays className="size-3.5" /> {showDates ? "Hide" : "Show"} the {calc.periods} due dates
            </button>
            {showDates && (
              <ol className="scroll-thin mt-2 flex max-h-36 animate-fade-in flex-wrap gap-1.5 overflow-y-auto rounded-lg border border-line bg-slate-50/60 p-2">
                {calc.dueDates.map((d, i) => (
                  <li key={d + i} className="rounded-md border border-line bg-white px-2 py-0.5 text-xs text-ink">
                    <span className="num text-muted">{i + 1}.</span> {formatDateShort(d)}
                  </li>
                ))}
              </ol>
            )}
          </div>

          <Field label="Date Joined" required error={errors.joinedAt}>
            <Input type="date" value={value.joinedAt} max={idx.today} onChange={(e) => onChange({ ...value, joinedAt: e.target.value })} invalid={!!errors.joinedAt} />
          </Field>
          <Field label="Payout Position" calculated>
            <Input value={`Position ${g.slotCount + 1} · payout ${formatDate(calc.payoutDates[g.slotCount])} · ${formatPeso(calc.payoutPerSlot)}`} readOnly tabIndex={-1} className="bg-slate-50 text-ink" aria-readonly />
          </Field>
          {already && (
            <Callout tone="warning" className="sm:col-span-2">
              This member already holds a position in {g.name}.
            </Callout>
          )}
        </>
      )}
    </div>
  );
}
