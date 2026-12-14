"use client";

import { ArrowDown, ArrowUp, ArrowUpDown } from "lucide-react";
import { cn } from "@/lib/format";
import { Th } from "./primitives";

export function SortTh<K extends string>({
  k,
  sort,
  onSort,
  children,
  align,
}: {
  k: K;
  sort: { key: K; dir: "asc" | "desc" };
  onSort: (k: K) => void;
  children: React.ReactNode;
  align?: "left" | "right";
}) {
  const active = sort.key === k;
  const Icon = !active ? ArrowUpDown : sort.dir === "asc" ? ArrowUp : ArrowDown;
  return (
    <Th align={align}>
      <button
        onClick={() => onSort(k)}
        className={cn("inline-flex items-center gap-1 rounded transition hover:text-ink focus-visible:ring-2 focus-visible:ring-primary focus-visible:outline-none", active && "text-ink", align === "right" && "flex-row-reverse")}
      >
        {children}
        <Icon className={cn("size-3", !active && "opacity-40")} />
      </button>
    </Th>
  );
}
