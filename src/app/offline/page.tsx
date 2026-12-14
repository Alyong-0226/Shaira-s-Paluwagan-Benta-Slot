import { WifiOff } from "lucide-react";
import type { Metadata } from "next";

export const metadata: Metadata = { title: "Offline" };

/** Shown by the service worker when a page cannot load. Contains no financial data. */
export default function OfflinePage() {
  return (
    <div className="flex min-h-dvh items-center justify-center bg-canvas px-4">
      <div className="max-w-sm text-center">
        <span className="mx-auto inline-flex size-14 items-center justify-center rounded-2xl bg-slate-100 text-muted">
          <WifiOff className="size-7" strokeWidth={1.75} />
        </span>
        <h1 className="mt-4 text-lg font-medium text-ink">You are currently offline</h1>
        <p className="mt-2 text-sm text-muted">
          This app needs a server connection to show and record financial information. Payments, transfers and payout releases cannot be approved until the connection is restored.
        </p>
        <a href="/dashboard" className="mt-5 inline-flex h-10 items-center rounded-lg bg-primary px-4 text-sm font-medium text-white transition hover:bg-primary-600">
          Try again
        </a>
      </div>
    </div>
  );
}
