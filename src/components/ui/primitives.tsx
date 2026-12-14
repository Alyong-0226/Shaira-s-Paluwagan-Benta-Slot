"use client";

import { ChevronLeft, ChevronRight, Loader2, Search, X } from "lucide-react";
import Link from "next/link";
import { forwardRef, useId } from "react";
import { cn, initials } from "@/lib/format";

/* -------------------------------------------------------------- Button --- */

type Variant = "primary" | "secondary" | "ghost" | "danger" | "outline-danger";
type Size = "sm" | "md" | "lg" | "icon";

const variants: Record<Variant, string> = {
  primary: "bg-primary text-white hover:bg-primary-600 shadow-sm hover:shadow",
  secondary: "bg-white text-ink border border-line hover:bg-slate-50 hover:border-slate-300",
  ghost: "text-ink hover:bg-slate-100",
  danger: "bg-red-600 text-white hover:bg-red-700 shadow-sm",
  "outline-danger": "bg-white text-red-600 border border-red-200 hover:bg-red-50",
};
const sizes: Record<Size, string> = {
  sm: "h-8 px-3 text-[13px] gap-1.5",
  md: "h-10 px-4 text-sm gap-2",
  lg: "h-11 px-5 text-[15px] gap-2",
  icon: "size-9 justify-center",
};

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant;
  size?: Size;
  loading?: boolean;
  loadingText?: string;
  icon?: React.ElementType;
}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { variant = "primary", size = "md", loading, loadingText, icon: Icon, className, children, disabled, ...rest },
  ref
) {
  return (
    <button
      ref={ref}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      className={cn(
        "inline-flex shrink-0 items-center justify-center rounded-lg font-medium whitespace-nowrap select-none",
        "transition-[background-color,border-color,box-shadow,transform,color] duration-150 ease-out",
        "focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 focus-visible:outline-none",
        "enabled:active:scale-[0.97] disabled:cursor-not-allowed disabled:opacity-55",
        variants[variant],
        sizes[size],
        className
      )}
      {...rest}
    >
      {loading ? <Loader2 className="size-4 animate-spin" /> : Icon ? <Icon className="size-4" strokeWidth={2} /> : null}
      {loading && loadingText ? loadingText : children}
    </button>
  );
});

export function ButtonLink({
  href,
  variant = "secondary",
  size = "md",
  icon: Icon,
  className,
  children,
}: {
  href: string;
  variant?: Variant;
  size?: Size;
  icon?: React.ElementType;
  className?: string;
  children?: React.ReactNode;
}) {
  return (
    <Link
      href={href}
      className={cn(
        "inline-flex items-center justify-center rounded-lg font-medium whitespace-nowrap transition duration-150 active:scale-[0.97]",
        "focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 focus-visible:outline-none",
        variants[variant],
        sizes[size],
        className
      )}
    >
      {Icon && <Icon className="size-4" strokeWidth={2} />}
      {children}
    </Link>
  );
}

/* ---------------------------------------------------------------- Card --- */

export function Card({ className, children, ...rest }: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div className={cn("rounded-xl border border-line bg-card shadow-card", className)} {...rest}>
      {children}
    </div>
  );
}

export function CardHeader({
  title,
  action,
  icon: Icon,
  className,
}: {
  title: React.ReactNode;
  description?: React.ReactNode;
  action?: React.ReactNode;
  icon?: React.ElementType;
  className?: string;
}) {
  return (
    <div className={cn("flex items-start justify-between gap-3 border-b border-line px-4 py-3.5 sm:px-5", className)}>
      <div className="flex min-w-0 items-start gap-2.5">
        {Icon && <Icon className="mt-0.5 size-[18px] shrink-0 text-muted" strokeWidth={1.75} />}
        <div className="min-w-0">
          <h2 className="text-[15px] font-medium text-ink">{title}</h2>
          {/* helper text under section titles is not shown (client request) */}
        </div>
      </div>
      {action && <div className="shrink-0">{action}</div>}
    </div>
  );
}

/* --------------------------------------------------------------- Badge --- */

export type Tone = "gray" | "blue" | "green" | "amber" | "red" | "sky" | "violet";
const toneCls: Record<Tone, string> = {
  gray: "bg-slate-100 text-slate-700 ring-slate-200",
  blue: "bg-blue-50 text-blue-700 ring-blue-200",
  sky: "bg-primary-50 text-primary-700 ring-primary-100",
  green: "bg-emerald-50 text-emerald-700 ring-emerald-200",
  amber: "bg-amber-50 text-amber-800 ring-amber-200",
  red: "bg-red-50 text-red-700 ring-red-200",
  violet: "bg-violet-50 text-violet-700 ring-violet-200",
};
const dotCls: Record<Tone, string> = {
  gray: "bg-slate-400",
  blue: "bg-blue-500",
  sky: "bg-primary",
  green: "bg-emerald-500",
  amber: "bg-amber-500",
  red: "bg-red-500",
  violet: "bg-violet-500",
};

export function Badge({ tone = "gray", dot, children, className }: { tone?: Tone; dot?: boolean; children: React.ReactNode; className?: string }) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-xs font-medium whitespace-nowrap ring-1 ring-inset transition-colors duration-200",
        toneCls[tone],
        className
      )}
    >
      {dot && <span className={cn("size-1.5 rounded-full", dotCls[tone])} />}
      {children}
    </span>
  );
}

const statusTone: Record<string, Tone> = {
  // contributions
  Paid: "green",
  Unpaid: "gray",
  Overdue: "red",
  // groups
  Open: "sky",
  Full: "violet",
  Active: "green",
  Completed: "gray",
  Cancelled: "gray",
  // payouts
  Scheduled: "gray",
  Due: "amber",
  Released: "green",
  Delayed: "red",
  // sales
  Available: "sky",
  Reserved: "amber",
  Transferred: "violet",
  // misc
  Voided: "gray",
  Inactive: "gray",
};

export function StatusBadge({ status, className }: { status: string; className?: string }) {
  return (
    <Badge tone={statusTone[status] ?? "gray"} dot className={className}>
      {status}
    </Badge>
  );
}

/* -------------------------------------------------------------- Avatar --- */

const avatarTones = ["bg-sky-100 text-sky-700", "bg-emerald-100 text-emerald-700", "bg-amber-100 text-amber-800", "bg-violet-100 text-violet-700", "bg-rose-100 text-rose-700", "bg-teal-100 text-teal-700"];

export function Avatar({ name, size = "md" }: { name: string; size?: "sm" | "md" | "lg" }) {
  let h = 0;
  for (const ch of name) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return (
    <span
      aria-hidden
      className={cn(
        "inline-flex shrink-0 items-center justify-center rounded-full font-medium",
        avatarTones[h % avatarTones.length],
        size === "sm" ? "size-7 text-[11px]" : size === "lg" ? "size-14 text-lg" : "size-9 text-[13px]"
      )}
    >
      {initials(name)}
    </span>
  );
}

/* --------------------------------------------------------------- Forms --- */

export function Field({
  label,
  required,
  hint,
  error,
  children,
  className,
  htmlFor,
  calculated,
}: {
  label: string;
  required?: boolean;
  /** filled in by the system: no "(optional)" marker */
  calculated?: boolean;
  hint?: React.ReactNode;
  error?: string | null;
  children: React.ReactNode;
  className?: string;
  htmlFor?: string;
}) {
  return (
    <div className={cn("flex flex-col gap-1.5", className)}>
      <label htmlFor={htmlFor} className="text-[13px] font-medium text-ink">
        {label}
        {required && <span className="ml-0.5 text-red-500" aria-hidden>*</span>}
        {!required && !calculated && <span className="ml-1 font-normal text-muted">(optional)</span>}
      </label>
      {children}
      {error ? (
        <p className="animate-fade-in text-xs text-red-600" role="alert">
          {error}
        </p>
      ) : hint && typeof hint !== "string" ? (
        <div className="text-xs text-muted">{hint}</div>
      ) : null}
    </div>
  );
}

const inputBase =
  "w-full rounded-lg border border-line bg-white px-3 text-sm text-ink placeholder:text-slate-400 transition duration-150 " +
  "hover:border-slate-300 focus:border-primary focus:ring-3 focus:ring-primary/20 focus:outline-none disabled:bg-slate-50 disabled:text-muted";

export const Input = forwardRef<HTMLInputElement, React.InputHTMLAttributes<HTMLInputElement> & { invalid?: boolean }>(function Input(
  { className, invalid, ...rest },
  ref
) {
  return <input ref={ref} aria-invalid={invalid || undefined} className={cn(inputBase, "h-10", invalid && "border-red-400 focus:border-red-500 focus:ring-red-500/20", className)} {...rest} />;
});

export const Textarea = forwardRef<HTMLTextAreaElement, React.TextareaHTMLAttributes<HTMLTextAreaElement> & { invalid?: boolean }>(
  function Textarea({ className, invalid, ...rest }, ref) {
    return <textarea ref={ref} aria-invalid={invalid || undefined} className={cn(inputBase, "min-h-20 py-2", invalid && "border-red-400", className)} {...rest} />;
  }
);

export const Select = forwardRef<HTMLSelectElement, React.SelectHTMLAttributes<HTMLSelectElement> & { invalid?: boolean }>(function Select(
  { className, invalid, children, ...rest },
  ref
) {
  return (
    <select ref={ref} aria-invalid={invalid || undefined} className={cn(inputBase, "h-10 cursor-pointer pr-8", invalid && "border-red-400", className)} {...rest}>
      {children}
    </select>
  );
});

export function MoneyInput({ invalid, ...rest }: React.InputHTMLAttributes<HTMLInputElement> & { invalid?: boolean }) {
  return (
    <div className="relative">
      <span className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-sm text-muted">₱</span>
      <Input inputMode="decimal" autoComplete="off" placeholder="0.00" className="num pl-7" invalid={invalid} {...rest} />
    </div>
  );
}

export function Checkbox({ label, description, className, ...rest }: React.InputHTMLAttributes<HTMLInputElement> & { label: React.ReactNode; description?: React.ReactNode }) {
  void description; // helper text is not shown
  const id = useId();
  return (
    <label htmlFor={id} className={cn("flex cursor-pointer items-start gap-2.5", className)}>
      <input id={id} type="checkbox" className="mt-0.5 size-4 cursor-pointer rounded border-line accent-primary" {...rest} />
      <span className="text-sm">
        <span className="text-ink">{label}</span>

      </span>
    </label>
  );
}

export function Toggle({ checked, onChange, label }: { checked: boolean; onChange: (v: boolean) => void; label: string; description?: string }) {
  return (
    <div className="flex items-start justify-between gap-4">
      <div>
        <p className="text-sm text-ink">{label}</p>

      </div>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-label={label}
        onClick={() => onChange(!checked)}
        className={cn(
          "relative h-6 w-11 shrink-0 rounded-full transition-colors duration-200 focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 focus-visible:outline-none",
          checked ? "bg-primary" : "bg-slate-200"
        )}
      >
        <span className={cn("absolute top-0.5 left-0.5 size-5 rounded-full bg-white shadow transition-transform duration-200", checked && "translate-x-5")} />
      </button>
    </div>
  );
}

export function SearchInput({ value, onChange, placeholder = "Search…", className }: { value: string; onChange: (v: string) => void; placeholder?: string; className?: string }) {
  return (
    <div className={cn("relative", className)}>
      <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted" />
      <Input value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} className="pr-8 pl-9" aria-label={placeholder} />
      {value && (
        <button onClick={() => onChange("")} className="absolute top-1/2 right-2 -translate-y-1/2 rounded p-1 text-muted hover:text-ink" aria-label="Clear search">
          <X className="size-3.5" />
        </button>
      )}
    </div>
  );
}

/* --------------------------------------------------------- Page header --- */

export function PageHeader({ title, description, actions, back }: { title: string; description?: React.ReactNode; actions?: React.ReactNode; back?: { href: string; label: string } }) {
  return (
    <div className="mb-5 flex flex-col gap-3 sm:mb-6 sm:flex-row sm:items-end sm:justify-between">
      <div className="min-w-0">
        {back && (
          <Link href={back.href} className="mb-1.5 inline-flex items-center gap-1 text-[13px] text-muted transition hover:text-primary-700">
            <ChevronLeft className="size-4" />
            {back.label}
          </Link>
        )}
        <h1 className="text-xl font-medium tracking-tight text-ink sm:text-2xl">{title}</h1>
        {/* plain helper sentences are not shown; status and figures passed as elements still are */}
        {description && typeof description !== "string" && <div className="mt-1 text-sm text-muted">{description}</div>}
      </div>
      {actions && <div className="no-print flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

/* ---------------------------------------------------------- Stat card --- */

export function StatCard({
  label,
  value,
  sub,
  icon: Icon,
  tone = "sky",
  href,
  flag,
}: {
  label: string;
  value: React.ReactNode;
  sub?: React.ReactNode;
  icon: React.ElementType;
  tone?: "sky" | "green" | "amber" | "red" | "violet" | "gray";
  href?: string;
  flag?: React.ReactNode;
}) {
  const iconTone = {
    sky: "bg-primary-50 text-primary-700",
    green: "bg-emerald-50 text-emerald-600",
    amber: "bg-amber-50 text-amber-600",
    red: "bg-red-50 text-red-600",
    violet: "bg-violet-50 text-violet-600",
    gray: "bg-slate-100 text-slate-600",
  }[tone];
  const body = (
    <Card className={cn("h-full p-4 transition duration-150", href && "hover:border-slate-300 hover:shadow-md")}>
      <div className="flex items-start justify-between gap-3">
        <p className="text-[13px] text-muted">{label}</p>
        <span className={cn("inline-flex size-8 items-center justify-center rounded-lg", iconTone)}>
          <Icon className="size-4" strokeWidth={2} />
        </span>
      </div>
      <p className="num mt-1.5 text-[22px] leading-tight font-medium text-ink">{value}</p>
      {sub && <div className="mt-1 text-xs text-muted">{sub}</div>}
      {flag && <div className="mt-2">{flag}</div>}
    </Card>
  );
  return href ? (
    <Link href={href} className="block rounded-xl focus-visible:ring-2 focus-visible:ring-primary focus-visible:outline-none">
      {body}
    </Link>
  ) : (
    body
  );
}

/* --------------------------------------------------------- Empty state --- */

export function EmptyState({ icon: Icon, title, action }: { icon: React.ElementType; title: string; description?: string; action?: React.ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center px-6 py-12 text-center">
      <span className="mb-3 inline-flex size-11 items-center justify-center rounded-full bg-slate-100 text-muted">
        <Icon className="size-5" strokeWidth={1.75} />
      </span>
      <p className="text-sm font-medium text-ink">{title}</p>

      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

/* ---------------------------------------------------------- Pagination --- */

export function Pagination({ page, pageCount, total, onPage, pageSize }: { page: number; pageCount: number; total: number; onPage: (p: number) => void; pageSize: number }) {
  if (total === 0) return null;
  const from = (page - 1) * pageSize + 1;
  const to = Math.min(total, page * pageSize);
  return (
    <div className="flex items-center justify-between gap-3 border-t border-line px-4 py-3 text-[13px] text-muted sm:px-5">
      <span className="num">
        {from}–{to} of {total}
      </span>
      <div className="flex items-center gap-1">
        <Button variant="ghost" size="icon" onClick={() => onPage(page - 1)} disabled={page <= 1} aria-label="Previous page">
          <ChevronLeft className="size-4" />
        </Button>
        <span className="num px-2">
          {page} / {pageCount}
        </span>
        <Button variant="ghost" size="icon" onClick={() => onPage(page + 1)} disabled={page >= pageCount} aria-label="Next page">
          <ChevronRight className="size-4" />
        </Button>
      </div>
    </div>
  );
}

/* ---------------------------------------------------------------- Tabs --- */

export function Tabs<T extends string>({ tabs, value, onChange, className }: { tabs: { value: T; label: string; count?: number }[]; value: T; onChange: (v: T) => void; className?: string }) {
  return (
    <div role="tablist" className={cn("scroll-thin flex gap-1 overflow-x-auto border-b border-line", className)}>
      {tabs.map((t) => (
        <button
          key={t.value}
          role="tab"
          aria-selected={value === t.value}
          onClick={() => onChange(t.value)}
          className={cn(
            "relative -mb-px flex shrink-0 items-center gap-1.5 border-b-2 px-3 py-2.5 text-sm transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary",
            value === t.value ? "border-primary font-medium text-ink" : "border-transparent text-muted hover:text-ink"
          )}
        >
          {t.label}
          {t.count !== undefined && (
            <span className={cn("num rounded-full px-1.5 text-[11px]", value === t.value ? "bg-primary-50 text-primary-700" : "bg-slate-100 text-muted")}>{t.count}</span>
          )}
        </button>
      ))}
    </div>
  );
}

/* --------------------------------------------------------------- Table --- */

export function Table({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <div className="scroll-thin overflow-x-auto">
      <table className={cn("w-full min-w-[640px] border-collapse text-sm", className)}>{children}</table>
    </div>
  );
}
export function Th({ children, className, align = "left" }: { children?: React.ReactNode; className?: string; align?: "left" | "right" | "center" }) {
  return (
    <th
      scope="col"
      className={cn(
        "border-b border-line bg-slate-50/70 px-4 py-2.5 text-xs font-medium whitespace-nowrap text-muted first:pl-4 sm:first:pl-5 last:pr-4 sm:last:pr-5",
        align === "right" ? "text-right" : align === "center" ? "text-center" : "text-left",
        className
      )}
    >
      {children}
    </th>
  );
}
export function Td({ children, className, align = "left", colSpan }: { children?: React.ReactNode; className?: string; align?: "left" | "right" | "center"; colSpan?: number }) {
  return (
    <td
      colSpan={colSpan}
      className={cn(
        "border-b border-line px-4 py-3 align-middle first:pl-4 sm:first:pl-5 last:pr-4 sm:last:pr-5",
        align === "right" ? "num text-right" : align === "center" ? "text-center" : "",
        className
      )}
    >
      {children}
    </td>
  );
}
export function Tr({ children, className, onClick, flash }: { children: React.ReactNode; className?: string; onClick?: () => void; flash?: boolean }) {
  return (
    <tr
      onClick={onClick}
      className={cn("transition-colors duration-150 hover:bg-slate-50/80 [&:last-child>td]:border-b-0", onClick && "cursor-pointer", flash && "animate-flash", className)}
    >
      {children}
    </tr>
  );
}

/* ----------------------------------------------------------- Info rows --- */

export function DL({ items, className }: { items: { label: string; value: React.ReactNode }[]; className?: string }) {
  return (
    <dl className={cn("grid gap-x-6 gap-y-3 sm:grid-cols-2", className)}>
      {items.map((i) => (
        <div key={i.label} className="min-w-0">
          <dt className="text-xs text-muted">{i.label}</dt>
          <dd className="mt-0.5 text-sm break-words text-ink">{i.value}</dd>
        </div>
      ))}
    </dl>
  );
}

export function Callout({ tone = "info", title, children, icon: Icon, className }: { tone?: "info" | "warning" | "error" | "success"; title?: string; children?: React.ReactNode; icon?: React.ElementType; className?: string }) {
  const cls = {
    info: "bg-sky-50 border-sky-200 text-sky-900",
    warning: "bg-amber-50 border-amber-200 text-amber-900",
    error: "bg-red-50 border-red-200 text-red-900",
    success: "bg-emerald-50 border-emerald-200 text-emerald-900",
  }[tone];
  return (
    <div className={cn("flex gap-2.5 rounded-lg border px-3.5 py-3 text-[13px] leading-relaxed animate-fade-in", cls, className)} role={tone === "error" ? "alert" : undefined}>
      {Icon && <Icon className="mt-0.5 size-4 shrink-0" strokeWidth={2} />}
      <div className="min-w-0">
        {title && <p className="font-medium">{title}</p>}
        {children && <div className={cn(title && "mt-0.5", "opacity-90")}>{children}</div>}
      </div>
    </div>
  );
}
