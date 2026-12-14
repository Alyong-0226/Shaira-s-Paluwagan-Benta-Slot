import { cn } from "@/lib/format";
import { Card } from "./primitives";

export function Sk({ className }: { className?: string }) {
  return <div className={cn("skeleton", className)} aria-hidden />;
}

export function StatCardSkeleton() {
  return (
    <Card className="p-4">
      <div className="flex items-start justify-between">
        <Sk className="h-3.5 w-24" />
        <Sk className="size-8 rounded-lg" />
      </div>
      <Sk className="mt-2.5 h-6 w-28" />
      <Sk className="mt-2 h-3 w-36" />
    </Card>
  );
}

export function TableSkeleton({ rows = 6, cols = 5, header = true }: { rows?: number; cols?: number; header?: boolean }) {
  return (
    <Card className="overflow-hidden" aria-busy="true" aria-label="Loading">
      {header && (
        <div className="flex items-center justify-between gap-3 border-b border-line px-5 py-3.5">
          <Sk className="h-4 w-40" />
          <Sk className="h-8 w-24 rounded-lg" />
        </div>
      )}
      <div className="border-b border-line bg-slate-50/70 px-5 py-2.5">
        <div className="grid gap-4" style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }}>
          {Array.from({ length: cols }).map((_, i) => (
            <Sk key={i} className="h-3 w-16" />
          ))}
        </div>
      </div>
      {Array.from({ length: rows }).map((_, r) => (
        <div key={r} className="border-b border-line px-5 py-3.5 last:border-0">
          <div className="grid items-center gap-4" style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }}>
            {Array.from({ length: cols }).map((_, c) =>
              c === 0 ? (
                <div key={c} className="flex items-center gap-2.5">
                  <Sk className="size-7 shrink-0 rounded-full" />
                  <Sk className="h-3.5 w-full max-w-28" />
                </div>
              ) : c === cols - 1 ? (
                <Sk key={c} className="h-5 w-16 rounded-full" />
              ) : (
                <Sk key={c} className="h-3.5 w-3/4" />
              )
            )}
          </div>
        </div>
      ))}
    </Card>
  );
}

export function DashboardSkeleton() {
  return (
    <div aria-busy="true" aria-label="Loading dashboard">
      <Sk className="mb-2 h-7 w-48" />
      <Sk className="mb-6 h-4 w-72" />
      <div className="mb-5 flex flex-wrap gap-2">
        {Array.from({ length: 5 }).map((_, i) => (
          <Sk key={i} className="h-9 w-32 rounded-lg" />
        ))}
      </div>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {Array.from({ length: 8 }).map((_, i) => (
          <StatCardSkeleton key={i} />
        ))}
      </div>
      <div className="mt-5 grid grid-cols-1 gap-5 xl:grid-cols-3">
        <Card className="p-5 xl:col-span-2">
          <Sk className="h-4 w-40" />
          <div className="mt-5 flex h-48 items-end gap-3">
            {[60, 80, 45, 90, 70, 55].map((h, i) => (
              <div key={i} className="skeleton flex-1 rounded-md" style={{ height: `${h}%` }} />
            ))}
          </div>
        </Card>
        <Card className="p-5">
          <Sk className="h-4 w-28" />
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="mt-4 flex gap-3">
              <Sk className="size-8 shrink-0 rounded-full" />
              <div className="flex-1">
                <Sk className="h-3.5 w-3/4" />
                <Sk className="mt-2 h-3 w-1/2" />
              </div>
            </div>
          ))}
        </Card>
      </div>
      <div className="mt-5">
        <TableSkeleton rows={5} cols={5} />
      </div>
    </div>
  );
}

export function ProfileSkeleton() {
  return (
    <div aria-busy="true" aria-label="Loading profile">
      <Sk className="mb-2 h-3.5 w-20" />
      <div className="mb-6 flex items-center gap-4">
        <Sk className="size-14 rounded-full" />
        <div>
          <Sk className="h-6 w-48" />
          <Sk className="mt-2 h-4 w-32" />
        </div>
      </div>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {Array.from({ length: 4 }).map((_, i) => (
          <StatCardSkeleton key={i} />
        ))}
      </div>
      <div className="mt-5 grid grid-cols-1 gap-5 lg:grid-cols-3">
        <Card className="p-5">
          {Array.from({ length: 5 }).map((_, i) => (
            <div key={i} className="mb-4">
              <Sk className="h-3 w-20" />
              <Sk className="mt-1.5 h-4 w-36" />
            </div>
          ))}
        </Card>
        <div className="lg:col-span-2">
          <TableSkeleton rows={5} cols={5} />
        </div>
      </div>
    </div>
  );
}

export function PageSkeleton({ cards = 4, cols = 6 }: { cards?: number; cols?: number }) {
  return (
    <div aria-busy="true" aria-label="Loading">
      <Sk className="mb-2 h-7 w-52" />
      <Sk className="mb-6 h-4 w-80 max-w-full" />
      {cards > 0 && (
        <div className="mb-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
          {Array.from({ length: cards }).map((_, i) => (
            <StatCardSkeleton key={i} />
          ))}
        </div>
      )}
      <TableSkeleton rows={8} cols={cols} />
    </div>
  );
}
