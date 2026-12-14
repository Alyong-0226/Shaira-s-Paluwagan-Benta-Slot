"use client";

import { AlertOctagon, AlertTriangle, CheckCircle2, Info, X, XCircle } from "lucide-react";
import { createContext, useCallback, useContext, useMemo, useRef, useState } from "react";
import { cn } from "@/lib/format";

export type ToastKind = "success" | "error" | "warning" | "info" | "critical";

interface Toast {
  id: number;
  kind: ToastKind;
  title: string;
  description?: string;
  /** critical toasts stay until closed */
  sticky?: boolean;
  dedupeKey: string;
}

interface ToastApi {
  push: (t: { kind: ToastKind; title: string; description?: string; sticky?: boolean }) => void;
}

const Ctx = createContext<ToastApi | null>(null);

const icons = {
  success: CheckCircle2,
  error: XCircle,
  warning: AlertTriangle,
  info: Info,
  critical: AlertOctagon,
};
const tones = {
  success: "text-emerald-600",
  error: "text-red-600",
  warning: "text-amber-500",
  info: "text-sky-600",
  critical: "text-red-600",
};

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [toasts, setToasts] = useState<(Toast & { leaving?: boolean })[]>([]);
  const nextId = useRef(1);

  const dismiss = useCallback((id: number) => {
    setToasts((ts) => ts.map((t) => (t.id === id ? { ...t, leaving: true } : t)));
    setTimeout(() => setToasts((ts) => ts.filter((t) => t.id !== id)), 180);
  }, []);

  const push = useCallback<ToastApi["push"]>(
    (t) => {
      const dedupeKey = `${t.kind}:${t.title}:${t.description ?? ""}`;
      const id = nextId.current++;
      const sticky = t.sticky ?? t.kind === "critical";
      setToasts((ts) => {
        if (ts.some((x) => x.dedupeKey === dedupeKey && !x.leaving)) return ts; // avoid duplicates
        return [...ts.slice(-3), { ...t, id, sticky, dedupeKey }];
      });
      if (!sticky) setTimeout(() => dismiss(id), t.kind === "error" ? 7000 : 4500);
    },
    [dismiss]
  );

  const api = useMemo(() => ({ push }), [push]);

  return (
    <Ctx.Provider value={api}>
      {children}
      <div
        aria-live="polite"
        className="no-print pointer-events-none fixed inset-x-3 bottom-3 z-[70] flex flex-col items-end gap-2 sm:inset-x-auto sm:right-5 sm:bottom-5 sm:w-96"
      >
        {toasts.map((t) => {
          const Icon = icons[t.kind];
          return (
            <div
              key={t.id}
              role={t.kind === "error" || t.kind === "critical" ? "alert" : "status"}
              className={cn(
                "pointer-events-auto flex w-full items-start gap-3 rounded-xl border bg-white p-3.5 shadow-pop transition-all duration-200",
                t.kind === "critical" ? "border-red-200" : "border-line",
                t.leaving ? "translate-x-4 opacity-0" : "animate-slide-in"
              )}
            >
              <Icon className={cn("mt-0.5 size-5 shrink-0", tones[t.kind])} strokeWidth={2} />
              <div className="min-w-0 flex-1">
                <p className="text-sm font-medium text-ink">{t.title}</p>
                {t.description && <p className="mt-0.5 text-[13px] leading-snug text-muted">{t.description}</p>}
              </div>
              <button
                onClick={() => dismiss(t.id)}
                className="rounded-md p-1 text-muted transition hover:bg-slate-100 hover:text-ink focus-visible:ring-2 focus-visible:ring-primary focus-visible:outline-none"
                aria-label="Close notification"
              >
                <X className="size-4" />
              </button>
            </div>
          );
        })}
      </div>
    </Ctx.Provider>
  );
}

export function useToast() {
  const c = useContext(Ctx);
  if (!c) throw new Error("useToast must be used inside ToastProvider");
  return c;
}
