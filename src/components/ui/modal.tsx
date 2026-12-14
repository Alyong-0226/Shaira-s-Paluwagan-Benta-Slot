"use client";

import { AlertTriangle, X } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { cn } from "@/lib/format";
import { Button, Textarea } from "./primitives";

/**
 * Accessible modal: focus moves in on open and back on close, Esc closes
 * (unless busy), Tab is trapped, background scroll is locked.
 * On phones it opens as a bottom sheet so Record Payment is thumb-friendly.
 */
export function Modal({
  open,
  onClose,
  title,
  description,
  children,
  footer,
  size = "md",
  busy,
  icon: Icon,
  tone,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: React.ReactNode;
  children?: React.ReactNode;
  footer?: React.ReactNode;
  size?: "sm" | "md" | "lg" | "xl";
  busy?: boolean;
  icon?: React.ElementType;
  tone?: "default" | "danger" | "warning";
}) {
  const [mounted, setMounted] = useState(open);
  const [closing, setClosing] = useState(false);
  const panel = useRef<HTMLDivElement>(null);
  const lastFocus = useRef<HTMLElement | null>(null);
  const titleId = useId();

  /* eslint-disable react-hooks/set-state-in-effect -- open/close animation state machine */
  useEffect(() => {
    if (open) {
      lastFocus.current = document.activeElement as HTMLElement;
      setMounted(true);
      setClosing(false);
    } else if (mounted) {
      setClosing(true);
      const t = setTimeout(() => {
        setMounted(false);
        setClosing(false);
        lastFocus.current?.focus?.();
      }, 160);
      return () => clearTimeout(t);
    }
  }, [open, mounted]);
  /* eslint-enable react-hooks/set-state-in-effect */

  useEffect(() => {
    if (!mounted || closing) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const t = setTimeout(() => {
      const el = panel.current?.querySelector<HTMLElement>("[data-autofocus], input:not([type=hidden]):not([disabled]), select, textarea, button:not([data-close])");
      (el ?? panel.current)?.focus();
    }, 30);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !busy) onClose();
      if (e.key === "Tab" && panel.current) {
        const f = panel.current.querySelectorAll<HTMLElement>('a[href],button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])');
        if (!f.length) return;
        const first = f[0],
          last = f[f.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };
    document.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prev;
      clearTimeout(t);
      document.removeEventListener("keydown", onKey);
    };
  }, [mounted, closing, busy, onClose]);

  if (!mounted) return null;

  const width = { sm: "sm:max-w-md", md: "sm:max-w-lg", lg: "sm:max-w-2xl", xl: "sm:max-w-4xl" }[size];
  const iconTone = tone === "danger" ? "bg-red-50 text-red-600" : tone === "warning" ? "bg-amber-50 text-amber-600" : "bg-primary-50 text-primary-700";

  return createPortal(
    <div className="fixed inset-0 z-[60] flex items-end justify-center sm:items-center sm:p-4">
      <div
        className={cn("absolute inset-0 bg-slate-900/40 transition-opacity duration-150", closing ? "opacity-0" : "animate-fade-in")}
        onClick={() => !busy && onClose()}
        aria-hidden
      />
      <div
        ref={panel}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        className={cn(
          "relative flex max-h-[92dvh] w-full flex-col rounded-t-2xl bg-white shadow-pop outline-none sm:rounded-2xl",
          width,
          closing ? "translate-y-2 scale-[0.98] opacity-0 transition duration-150" : "animate-scale-in"
        )}
      >
        <div className="flex items-start gap-3 border-b border-line px-5 py-4">
          {Icon && (
            <span className={cn("inline-flex size-9 shrink-0 items-center justify-center rounded-full", iconTone)}>
              <Icon className="size-[18px]" strokeWidth={2} />
            </span>
          )}
          <div className="min-w-0 flex-1">
            <h2 id={titleId} className="text-base font-medium text-ink">
              {title}
            </h2>
            {description && typeof description !== "string" && <div className="mt-0.5 text-[13px] text-muted">{description}</div>}
          </div>
          <button
            data-close
            onClick={onClose}
            disabled={busy}
            className="-mt-1 -mr-1 rounded-lg p-1.5 text-muted transition hover:bg-slate-100 hover:text-ink focus-visible:ring-2 focus-visible:ring-primary focus-visible:outline-none disabled:opacity-40"
            aria-label="Close"
          >
            <X className="size-[18px]" />
          </button>
        </div>
        <div className="scroll-thin flex-1 overflow-y-auto px-5 py-4">{children}</div>
        {footer && <div className="flex flex-col-reverse gap-2 border-t border-line px-5 py-3.5 sm:flex-row sm:justify-end">{footer}</div>}
      </div>
    </div>,
    document.body
  );
}

/**
 * Confirmation prompt required by the blueprint on Record & Approve, Void,
 * Transfer, Release, Cancel and Reverse. Optionally collects a reason.
 */
export function ConfirmDialog({
  open,
  onClose,
  onConfirm,
  title,
  description,
  confirmLabel,
  loadingText,
  tone = "default",
  reason,
  children,
}: {
  open: boolean;
  onClose: () => void;
  onConfirm: (reason: string) => Promise<boolean | void> | boolean | void;
  title: string;
  description?: React.ReactNode;
  confirmLabel: string;
  loadingText?: string;
  tone?: "default" | "danger" | "warning";
  reason?: { label: string; placeholder?: string; min?: number };
  children?: React.ReactNode;
}) {
  const [busy, setBusy] = useState(false);
  const [text, setText] = useState("");
  const [err, setErr] = useState<string | null>(null);

  /* eslint-disable react-hooks/set-state-in-effect -- reset the form each time it opens */
  useEffect(() => {
    if (open) {
      setText("");
      setErr(null);
    }
  }, [open]);
  /* eslint-enable react-hooks/set-state-in-effect */

  async function go() {
    if (reason && text.trim().length < (reason.min ?? 5)) {
      setErr(`Please type at least ${reason.min ?? 5} characters.`);
      return;
    }
    setBusy(true);
    const r = await onConfirm(text.trim());
    setBusy(false);
    if (r !== false) onClose();
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      busy={busy}
      size="sm"
      title={title}
      icon={AlertTriangle}
      tone={tone}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={busy}>
            Go back
          </Button>
          <Button variant={tone === "danger" ? "danger" : "primary"} onClick={go} loading={busy} loadingText={loadingText ?? "Processing…"}>
            {confirmLabel}
          </Button>
        </>
      }
    >
      {description && <div className="text-sm leading-relaxed text-ink">{description}</div>}
      {children}
      {reason && (
        <div className="mt-4 flex flex-col gap-1.5">
          <label className="text-[13px] font-medium text-ink">
            {reason.label}
            <span className="ml-0.5 text-red-500">*</span>
          </label>
          <Textarea value={text} onChange={(e) => setText(e.target.value)} placeholder={reason.placeholder} maxLength={300} invalid={!!err} data-autofocus />
          {err && <p className="text-xs text-red-600">{err}</p>}
        </div>
      )}
    </Modal>
  );
}
