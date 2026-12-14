"use client";

import { useEffect, useMemo, useState } from "react";

/** Client-side paging for in-memory lists. Resets to page 1 when the filter key changes. */
export function usePaged<T>(items: T[], pageSize: number, resetKey: string) {
  const [page, setPage] = useState(1);
  /* eslint-disable-next-line react-hooks/set-state-in-effect */
  useEffect(() => setPage(1), [resetKey]);
  const pageCount = Math.max(1, Math.ceil(items.length / pageSize));
  const safe = Math.min(page, pageCount);
  const rows = useMemo(() => items.slice((safe - 1) * pageSize, safe * pageSize), [items, safe, pageSize]);
  return { rows, page: safe, pageCount, setPage, total: items.length, pageSize };
}

export type SortDir = "asc" | "desc";
export function useSort<K extends string>(initial: K, dir: SortDir = "asc") {
  const [sort, setSort] = useState<{ key: K; dir: SortDir }>({ key: initial, dir });
  const toggle = (key: K) => setSort((s) => (s.key === key ? { key, dir: s.dir === "asc" ? "desc" : "asc" } : { key, dir: "asc" }));
  return { sort, toggle };
}
