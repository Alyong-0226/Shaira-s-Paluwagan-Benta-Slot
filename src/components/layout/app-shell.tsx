"use client";

import {
  Bell,
  ChevronsLeft,
  ChevronsRight,
  LogOut,
  Menu,
  Wifi,
  WifiOff,
  X,
} from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { allAlerts, countBy, unresolved } from "@/lib/alerts";
import { cn } from "@/lib/format";
import { useData, useStore } from "@/lib/store";
import { Avatar, Button } from "@/components/ui/primitives";
import { Sk } from "@/components/ui/skeleton";
import { isActive, nav, type NavItem, type NavKey } from "./nav";

function useBadges() {
  const data = useData();
  return useMemo(() => {
    if (!data) return null;
    const { db, idx } = data;
    const rows = allAlerts(db, idx);
    const open = unresolved(rows).filter((r) => r.status === "open");
    const c = countBy(open);
    const unread = unresolved(rows).filter((r) => !r.read).length;
    const overdue = [...idx.cStatus.values()].filter((s) => s === "Overdue").length;
    const benta = db.sales.filter((s) => s.status === "Reserved" || ((s.status === "Transferred" || s.status === "Completed") && !s.sellerPaid)).length;
    const people = [...idx.personSummary.entries()].filter(([id, p]) => p.incomplete && idx.person.get(id)?.active).length;
    const groups = rows.filter((r) => r.module === "Groups" && r.status !== "resolved" && (r.severity === "error" || r.severity === "critical")).length;
    const badges: Record<NavKey, { n: number; tone: "red" | "amber" | "sky" } | null> = {
      people: people ? { n: people, tone: "amber" } : null,
      approvals: overdue ? { n: overdue, tone: "red" } : null,
      benta: benta ? { n: benta, tone: "amber" } : null,
      groups: groups ? { n: groups, tone: "red" } : null,
      notifications: unread ? { n: unread, tone: "red" } : null,
    };
    return { badges, critical: c.critical, openCount: unread };
  }, [data]);
}

function NavBadge({ b, collapsed }: { b: { n: number; tone: "red" | "amber" | "sky" } | null; collapsed: boolean }) {
  if (!b) return null;
  const tone = b.tone === "red" ? "bg-red-500 text-white" : b.tone === "amber" ? "bg-amber-400 text-amber-950" : "bg-primary text-white";
  return collapsed ? (
    <span className={cn("absolute top-1.5 right-1.5 size-2 rounded-full ring-2 ring-white", tone)} aria-label={`${b.n} items need attention`} />
  ) : (
    <span className={cn("num ml-auto min-w-5 rounded-full px-1.5 text-center text-[11px] leading-5 font-medium", tone)} aria-label={`${b.n} items need attention`}>
      {b.n > 99 ? "99+" : b.n}
    </span>
  );
}

function SidebarContent({ collapsed, onNavigate }: { collapsed: boolean; onNavigate?: () => void }) {
  const pathname = usePathname();
  const store = useStore();
  const badges = useBadges();
  const s = store.db?.settings;

  const item = (n: NavItem) => {
    const active = isActive(n, pathname);
    const Icon = n.icon;
    const b = n.badge && badges ? badges.badges[n.badge] : null;
    return (
      <li key={n.href}>
        <Link
          href={n.href}
          onClick={onNavigate}
          title={collapsed ? n.label : undefined}
          aria-current={active ? "page" : undefined}
          className={cn(
            "group relative flex min-h-10 items-center gap-3 rounded-lg px-3 py-2 text-sm transition-colors duration-150",
            "focus-visible:ring-2 focus-visible:ring-primary focus-visible:outline-none",
            active ? "bg-primary-50 font-medium text-primary-700" : "text-slate-600 hover:bg-slate-100 hover:text-ink",
            collapsed && "justify-center px-0"
          )}
        >
          {active && <span className="absolute top-2 bottom-2 left-0 w-[3px] rounded-r-full bg-primary" aria-hidden />}
          <Icon className={cn("size-[18px] shrink-0 transition-transform duration-150 group-hover:scale-105", active ? "text-primary-700" : "text-slate-500")} strokeWidth={1.75} />
          {!collapsed && <span className="leading-snug">{n.label}</span>}
          <NavBadge b={b} collapsed={collapsed} />
        </Link>
      </li>
    );
  };

  return (
    <div className="flex h-full flex-col">
      <div className={cn("flex h-16 shrink-0 items-center gap-2.5 border-b border-line px-4", collapsed && "justify-center px-0")}>
        <Image src="/brand-mark.png" alt="" width={203} height={256} className="h-9 w-auto shrink-0" priority />
        {!collapsed && (
          <div className="min-w-0 leading-tight">
            <p className="truncate text-[15px] font-bold tracking-wide text-[#213A6E]">SHAIRA&apos;S</p>
            <p className="truncate text-[12px] text-[#00619F]">Paluwagan &amp; Benta Slot</p>
          </div>
        )}
      </div>
      <nav className="scroll-thin flex-1 overflow-y-auto px-3 py-4" aria-label="Main">
        {!badges && !store.db ? (
          <div className="space-y-2">
            {Array.from({ length: 10 }).map((_, i) => (
              <Sk key={i} className="h-9 w-full rounded-lg" />
            ))}
          </div>
        ) : (
          <ul className="space-y-0.5">{nav.map(item)}</ul>
        )}
      </nav>
      <div className={cn("border-t border-line p-3", collapsed && "px-2")}>
        <div className={cn("flex items-center gap-2.5 rounded-lg p-1.5", collapsed && "flex-col")}>
          <Avatar name={s?.adminName ?? "Admin"} size="sm" />
          {!collapsed && (
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm text-ink">{s?.adminName ?? "Admin"}</p>
              <p className="truncate text-[11px] text-muted">Administrator</p>
            </div>
          )}
          <button
            onClick={() => store.logout()}
            className="rounded-lg p-2 text-muted transition hover:bg-slate-100 hover:text-red-600 focus-visible:ring-2 focus-visible:ring-primary focus-visible:outline-none"
            title="Sign out"
            aria-label="Sign out"
          >
            <LogOut className="size-4" />
          </button>
        </div>
      </div>
    </div>
  );
}

function OnlineIndicator() {
  const { online } = useStore();
  return (
    <span
      className={cn(
        "hidden items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium sm:inline-flex",
        online ? "bg-emerald-50 text-emerald-700" : "bg-red-50 text-red-700"
      )}
      role="status"
    >
      {online ? <Wifi className="size-3.5" /> : <WifiOff className="size-3.5" />}
      {online ? "Online" : "Offline"}
    </span>
  );
}

export function AppShell({ children }: { children: React.ReactNode }) {
  const [collapsed, setCollapsed] = useState(false);
  const [drawer, setDrawer] = useState(false);
  const pathname = usePathname();
  const store = useStore();
  const badges = useBadges();
  const prevCritical = useRef(0);
  const [pulse, setPulse] = useState(false);

  /* eslint-disable react-hooks/set-state-in-effect -- UI sync with route / preference */
  useEffect(() => setDrawer(false), [pathname]);
  useEffect(() => {
    setCollapsed(localStorage.getItem("mbh-sidebar") === "1"); // UI preference only
  }, []);
  // one-time pulse when a NEW critical notification appears
  useEffect(() => {
    const n = badges?.critical ?? 0;
    if (n > prevCritical.current) {
      setPulse(true);
      const t = setTimeout(() => setPulse(false), 1300);
      prevCritical.current = n;
      return () => clearTimeout(t);
    }
    prevCritical.current = n;
  }, [badges?.critical]);
  /* eslint-enable react-hooks/set-state-in-effect */

  const toggle = () => {
    setCollapsed((c) => {
      localStorage.setItem("mbh-sidebar", c ? "0" : "1");
      return !c;
    });
  };

  return (
    <div className="min-h-dvh bg-canvas">
      {/* Desktop sidebar */}
      <aside
        className={cn(
          "no-print fixed inset-y-0 left-0 z-30 hidden border-r border-line bg-white transition-[width] duration-200 ease-out lg:block",
          collapsed ? "w-[72px]" : "w-64"
        )}
      >
        <SidebarContent collapsed={collapsed} />
        <button
          onClick={toggle}
          className="absolute top-[22px] -right-3 inline-flex size-6 items-center justify-center rounded-full border border-line bg-white text-muted shadow-sm transition hover:text-ink focus-visible:ring-2 focus-visible:ring-primary focus-visible:outline-none"
          aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
        >
          {collapsed ? <ChevronsRight className="size-3.5" /> : <ChevronsLeft className="size-3.5" />}
        </button>
      </aside>

      {/* Mobile drawer */}
      {drawer && (
        <div className="no-print fixed inset-0 z-50 lg:hidden">
          <div className="absolute inset-0 animate-fade-in bg-slate-900/40" onClick={() => setDrawer(false)} aria-hidden />
          <aside className="absolute inset-y-0 left-0 w-72 max-w-[85vw] animate-drawer-in bg-white shadow-pop" aria-label="Navigation">
            <button onClick={() => setDrawer(false)} className="absolute top-4 right-3 z-10 rounded-lg p-1.5 text-muted hover:bg-slate-100" aria-label="Close menu">
              <X className="size-5" />
            </button>
            <SidebarContent collapsed={false} onNavigate={() => setDrawer(false)} />
          </aside>
        </div>
      )}

      <div className={cn("flex min-h-dvh flex-col transition-[padding] duration-200 ease-out", collapsed ? "lg:pl-[72px]" : "lg:pl-64")}>
        <header className="no-print sticky top-0 z-20 flex h-16 items-center gap-2 border-b border-line bg-white/90 px-3 backdrop-blur sm:px-5">
          <Button variant="ghost" size="icon" className="lg:hidden" onClick={() => setDrawer(true)} aria-label="Open menu">
            <Menu className="size-5" />
          </Button>
          <div className="flex-1" />
          <OnlineIndicator />
          <Link
            href="/notifications"
            className={cn(
              "relative inline-flex size-10 items-center justify-center rounded-lg text-slate-600 transition hover:bg-slate-100 hover:text-ink focus-visible:ring-2 focus-visible:ring-primary focus-visible:outline-none",
              pulse && "animate-pulse-once"
            )}
            aria-label={`Notifications${badges?.openCount ? `, ${badges.openCount} unread` : ""}`}
          >
            <Bell className="size-5" strokeWidth={1.75} />
            {!!badges?.openCount && (
              <span className={cn("num absolute top-1 right-1 min-w-4 rounded-full px-1 text-center text-[10px] leading-4 font-medium text-white", "bg-red-500")}>
                {badges.openCount > 99 ? "99+" : badges.openCount}
              </span>
            )}
          </Link>
        </header>
        {!store.online && (
          <div className="no-print flex animate-fade-in items-center gap-2 border-b border-red-200 bg-red-50 px-4 py-2 text-[13px] text-red-800" role="alert">
            <WifiOff className="size-4 shrink-0" />
            You are currently offline. Financial transactions cannot be approved until the server connection is restored. Figures shown may be out of date.
          </div>
        )}
        <main className="print-full mx-auto w-full max-w-[1400px] flex-1 px-3 py-5 sm:px-6 sm:py-7">
          <div key={pathname} className="animate-fade-up">
            {children}
          </div>
        </main>
        <footer className="no-print px-6 pb-5 text-center text-[11px] text-slate-400">
          © Shaira&apos;s Paluwagan and Benta Slot · All records are saved securely online
        </footer>
      </div>
    </div>
  );
}
