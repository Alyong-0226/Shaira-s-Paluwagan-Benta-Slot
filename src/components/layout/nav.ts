import {
  ArrowLeftRight,
  BadgeCheck,
  BarChart3,
  Bell,
  LayoutDashboard,
  ScrollText,
  Settings,
  Users,
  UsersRound,
  type LucideIcon,
} from "lucide-react";

export type NavKey = "people" | "approvals" | "benta" | "notifications" | "groups";

export interface NavItem {
  href: string;
  label: string;
  icon: LucideIcon;
  badge?: NavKey;
  /** other routes that belong under this label (kept pages moved under it) */
  also?: string[];
}

/** Sidebar, in the client's order. */
export const nav: NavItem[] = [
  { href: "/dashboard", label: "Overview / Dashboard", icon: LayoutDashboard },
  { href: "/groups", label: "Paluwagan Management", icon: UsersRound, badge: "groups", also: ["/payouts"] },
  { href: "/people", label: "Member Management", icon: Users, badge: "people" },
  { href: "/benta-slot", label: "Benta Slot Management", icon: ArrowLeftRight, badge: "benta", also: ["/buyers"] },
  { href: "/payments", label: "Payment Approvals", icon: BadgeCheck, badge: "approvals", also: ["/payment-history"] },
  { href: "/reports", label: "Collections and Financial Reports", icon: BarChart3 },
  { href: "/activity-log", label: "Activity Log", icon: ScrollText },
  { href: "/notifications", label: "Notifications", icon: Bell, badge: "notifications" },
  { href: "/settings", label: "Settings", icon: Settings },
];

export function isActive(n: NavItem, pathname: string) {
  return [n.href, ...(n.also ?? [])].some((h) => pathname === h || pathname.startsWith(h + "/"));
}
