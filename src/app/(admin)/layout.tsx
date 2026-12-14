"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef } from "react";
import { FlowsProvider } from "@/components/flows/flows-provider";
import { AppShell } from "@/components/layout/app-shell";
import { SplashScreen } from "@/components/pwa/splash";
import { useStore } from "@/lib/store";

/**
 * Client-side route guard for the Admin area.
 * NOTE: this only improves UX. The real backend must enforce authentication
 * and authorization on every endpoint; hiding pages is not access control.
 */
export default function AdminLayout({ children }: { children: React.ReactNode }) {
  const store = useStore();
  const router = useRouter();
  const { session, load, logout, loadError } = store;
  const timeoutMin = store.db?.settings.sessionTimeoutMinutes ?? 30;
  const last = useRef(0);

  useEffect(() => {
    if (session.status === "out") router.replace("/login");
    if (session.status === "in") load();
  }, [session.status, router, load]);

  // Expire the session after inactivity
  useEffect(() => {
    if (session.status !== "in") return;
    last.current = Date.now();
    const bump = () => (last.current = Date.now());
    const events = ["pointerdown", "keydown", "scroll", "touchstart"] as const;
    events.forEach((e) => window.addEventListener(e, bump, { passive: true }));
    const t = setInterval(() => {
      if (Date.now() - last.current > timeoutMin * 60_000) logout("expired");
    }, 15_000);
    return () => {
      events.forEach((e) => window.removeEventListener(e, bump));
      clearInterval(t);
    };
  }, [session.status, timeoutMin, logout]);

  if (session.status !== "in") return <SplashScreen label={session.status === "out" ? "Redirecting to sign in" : "Starting up"} />;

  if (loadError && !store.db)
    return (
      <div className="flex min-h-dvh items-center justify-center bg-canvas px-4">
        <div className="w-full max-w-md rounded-2xl border border-line bg-white p-6 text-center shadow-card">
          <h1 className="text-lg font-medium">Could not load your data</h1>
          <p className="mt-2 text-sm text-muted">{loadError}</p>
          <div className="mt-5 flex justify-center gap-2">
            <button type="button" className="rounded-lg bg-primary px-4 py-2 text-sm font-medium text-white" onClick={() => load()}>
              Try again
            </button>
            <button type="button" className="rounded-lg border border-line px-4 py-2 text-sm" onClick={() => logout()}>
              Sign out
            </button>
          </div>
        </div>
      </div>
    );

  return (
    <FlowsProvider>
      <AppShell>{children}</AppShell>
    </FlowsProvider>
  );
}
