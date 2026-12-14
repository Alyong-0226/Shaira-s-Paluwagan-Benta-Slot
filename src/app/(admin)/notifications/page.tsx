"use client";

import { ArrowLeftRight, Bell, CalendarClock, Check, CheckCheck, ChevronRight, Users, UsersRound, Wallet } from "lucide-react";
import Link from "next/link";
import { useMemo } from "react";
import { Button, Card, EmptyState, PageHeader, Pagination } from "@/components/ui/primitives";
import { PageSkeleton } from "@/components/ui/skeleton";
import { allAlerts, unresolved } from "@/lib/alerts";
import { cn, formatDateTime } from "@/lib/format";
import { useData } from "@/lib/store";
import type { AlertModule } from "@/lib/types";
import { usePaged } from "@/lib/use-list";

const icon: Record<AlertModule, React.ElementType> = {
  People: Users,
  Groups: UsersRound,
  Payments: Wallet,
  Payouts: CalendarClock,
  "Benta Slot": ArrowLeftRight,
  System: Bell,
};

/** A simple list of things that need attention: overdue contributions, upcoming payouts, Benta Slot items. */
export default function NotificationsPage() {
  const data = useData();
  const rows = useMemo(
    () => (data ? unresolved(allAlerts(data.db, data.idx)).sort((a, b) => b.detectedAt.localeCompare(a.detectedAt)) : []),
    [data]
  );
  const paged = usePaged(rows, 15, "");

  if (!data) return <PageSkeleton cards={0} />;

  return (
    <div>
      <PageHeader
        title="Notifications"
        actions={
          <Button variant="secondary" icon={CheckCheck} disabled={!rows.some((r) => !r.read)} onClick={() => data.actions.markAllNotificationsRead(rows.map((r) => r.key))}>
            Mark All as Read
          </Button>
        }
      />
      <Card className="overflow-hidden">
        {rows.length === 0 ? (
          <EmptyState icon={Bell} title="No notifications" />
        ) : (
          <>
            <ul className="divide-y divide-line">
              {paged.rows.map((a) => {
                const Icon = icon[a.module] ?? Bell;
                const body = (
                  <>
                    <span className={cn("inline-flex size-9 shrink-0 items-center justify-center rounded-lg", a.read ? "bg-slate-100 text-slate-500" : "bg-primary-50 text-primary-700")}>
                      <Icon className="size-[18px]" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className={cn("flex items-center gap-2 text-sm text-ink", a.read ? "font-normal" : "font-semibold")}>
                        {!a.read && <span className="size-2 shrink-0 rounded-full bg-red-500" aria-label="Unread" />}
                        {a.title}
                      </span>
                      <span className="block text-[13px] text-muted">{a.description}</span>
                      <span className="mt-0.5 block text-xs text-slate-400">{formatDateTime(a.detectedAt)}</span>
                    </span>
                  </>
                );
                return (
                  <li key={a.key} className="flex animate-fade-in items-center gap-3 px-4 py-3.5 sm:px-5">
                    {a.href ? (
                      <Link href={a.href} className="flex min-w-0 flex-1 items-center gap-3 rounded-lg hover:text-primary-700">
                        {body}
                        <ChevronRight className="size-4 shrink-0 text-slate-400" />
                      </Link>
                    ) : (
                      <div className="flex min-w-0 flex-1 items-center gap-3">{body}</div>
                    )}
                    {a.kind === "event" && (
                      <Button size="sm" variant="ghost" icon={Check} onClick={() => data.actions.resolveAlert(a.key, "Marked as done")}>
                        Done
                      </Button>
                    )}
                  </li>
                );
              })}
            </ul>
            <Pagination {...paged} onPage={paged.setPage} />
          </>
        )}
      </Card>
    </div>
  );
}
