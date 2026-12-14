"use client";

import { RefreshCw } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useToast } from "@/components/ui/toast";
import { useStore } from "@/lib/store";

/**
 * Registers /sw.js in production, announces updates, and reports
 * connection loss / restore as toasts.
 */
export function ServiceWorker() {
  const toast = useToast();
  const { online } = useStore();
  const prev = useRef(true);
  const [waiting, setWaiting] = useState<ServiceWorker | null>(null);

  useEffect(() => {
    if (prev.current === online) return; // only announce real changes
    prev.current = online;
    toast.push(
      online
        ? { kind: "success", title: "Connection restored", description: "You can record transactions again." }
        : { kind: "warning", title: "Server connection lost", description: "Financial actions are paused until you are back online.", sticky: true }
    );
  }, [online, toast]);

  useEffect(() => {
    if (process.env.NODE_ENV !== "production" || !("serviceWorker" in navigator)) return;
    navigator.serviceWorker
      .register("/sw.js", { scope: "/", updateViaCache: "none" })
      .then((reg) => {
        const watch = (w: ServiceWorker | null) =>
          w?.addEventListener("statechange", () => {
            if (w.state === "installed" && navigator.serviceWorker.controller) setWaiting(w);
          });
        if (reg.waiting && navigator.serviceWorker.controller) setWaiting(reg.waiting);
        reg.addEventListener("updatefound", () => watch(reg.installing));
      })
      .catch(() => {});
    let reloaded = false;
    navigator.serviceWorker.addEventListener("controllerchange", () => {
      if (!reloaded) {
        reloaded = true;
        window.location.reload();
      }
    });
  }, []);

  if (!waiting) return null;
  return (
    <div className="no-print fixed inset-x-3 bottom-3 z-[65] flex animate-fade-up items-center gap-3 rounded-xl border border-line bg-white p-3 shadow-pop sm:left-auto sm:w-96">
      <RefreshCw className="size-5 text-primary-700" />
      <p className="flex-1 text-sm">An update is available.</p>
      <button
        className="rounded-lg bg-primary px-3 py-1.5 text-[13px] font-medium text-white transition hover:bg-primary-600 active:scale-[0.97]"
        onClick={() => waiting.postMessage({ type: "SKIP_WAITING" })}
      >
        Update now
      </button>
    </div>
  );
}
