"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/format";

const SECTIONS: Record<string, { href: string; label: string }[]> = {
  payments: [
    { href: "/payments", label: "Approve Payments" },
    { href: "/payment-history", label: "Payment History" },
  ],
  benta: [
    { href: "/benta-slot", label: "Slot Sales" },
    { href: "/buyers", label: "Buyers" },
  ],
  groups: [
    { href: "/groups", label: "Groups" },
    { href: "/payouts", label: "Payout Schedule" },
  ],
};

/** Page tabs that join related pages under one sidebar item. */
export function SectionTabs({ section }: { section: keyof typeof SECTIONS }) {
  const pathname = usePathname();
  return (
    <nav className="mb-5 flex gap-1 border-b border-line" aria-label="Section">
      {SECTIONS[section].map((t) => {
        const active = pathname === t.href;
        return (
          <Link
            key={t.href}
            href={t.href}
            aria-current={active ? "page" : undefined}
            className={cn(
              "-mb-px border-b-2 px-3 py-2 text-sm transition",
              active ? "border-primary font-medium text-primary-700" : "border-transparent text-muted hover:text-ink"
            )}
          >
            {t.label}
          </Link>
        );
      })}
    </nav>
  );
}
