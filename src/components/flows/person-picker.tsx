"use client";

import { Check, Search, UserPlus } from "lucide-react";
import { useMemo, useState } from "react";
import { cn, formatPeso } from "@/lib/format";
import { useData } from "@/lib/store";
import type { ID } from "@/lib/types";
import { Avatar, Badge, Input } from "@/components/ui/primitives";

/** Searchable People list used by Record Payment, Assign slot and Reserve. */
export function PersonPicker({
  value,
  onChange,
  exclude = [],
  onCreateNew,
  showBalance,
  filter,
  autoFocus,
}: {
  value: ID | null;
  onChange: (id: ID) => void;
  exclude?: ID[];
  onCreateNew?: () => void;
  showBalance?: boolean;
  filter?: (id: ID) => boolean;
  autoFocus?: boolean;
}) {
  const data = useData();
  const [q, setQ] = useState("");
  const list = useMemo(() => {
    if (!data) return [];
    const term = q.trim().toLowerCase();
    return data.db.people
      .filter((p) => p.active && !exclude.includes(p.id) && (!filter || filter(p.id)))
      .filter((p) => !term || p.fullName.toLowerCase().includes(term))
      .sort((a, b) => {
        if (showBalance) {
          const sa = data.idx.personSummary.get(a.id)!,
            sb = data.idx.personSummary.get(b.id)!;
          return sb.overdueCount - sa.overdueCount || a.fullName.localeCompare(b.fullName);
        }
        return a.fullName.localeCompare(b.fullName);
      });
  }, [data, q, exclude, filter, showBalance]);

  if (!data) return null;
  return (
    <div className="rounded-lg border border-line">
      <div className="relative border-b border-line">
        <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted" />
        <Input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Search by name"
          className="rounded-b-none border-0 pl-9 focus:ring-0"
          aria-label="Search people"
          autoFocus={autoFocus}
          data-autofocus={autoFocus || undefined}
        />
      </div>
      <ul className="scroll-thin max-h-60 overflow-y-auto p-1" role="listbox" aria-label="People">
        {list.length === 0 && <li className="px-3 py-6 text-center text-[13px] text-muted">No matching people.</li>}
        {list.map((p) => {
          const s = data.idx.personSummary.get(p.id)!;
          const sel = value === p.id;
          return (
            <li key={p.id}>
              <button
                type="button"
                role="option"
                aria-selected={sel}
                onClick={() => onChange(p.id)}
                className={cn(
                  "flex w-full items-center gap-2.5 rounded-md px-2.5 py-2 text-left transition-colors duration-100 focus-visible:ring-2 focus-visible:ring-primary focus-visible:outline-none",
                  sel ? "bg-primary-50" : "hover:bg-slate-50"
                )}
              >
                <Avatar name={p.fullName} size="sm" />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm text-ink">{p.fullName}</span>
                  <span className="block truncate text-xs text-muted">{p.messengerName || p.contactNumber || "No contact details"}</span>
                </span>
                {showBalance && s.overdueCount > 0 && <Badge tone="red">{s.overdueCount} overdue</Badge>}
                {showBalance && s.overdueCount === 0 && s.balance > 0 && <span className="num text-xs text-muted">{formatPeso(s.balance)}</span>}
                {sel && <Check className="size-4 text-primary-700" />}
              </button>
            </li>
          );
        })}
      </ul>
      {onCreateNew && (
        <button
          type="button"
          onClick={onCreateNew}
          className="flex w-full items-center gap-2 border-t border-line px-3.5 py-2.5 text-[13px] font-medium text-primary-700 transition hover:bg-primary-50"
        >
          <UserPlus className="size-4" /> Add a new person
        </button>
      )}
    </div>
  );
}
