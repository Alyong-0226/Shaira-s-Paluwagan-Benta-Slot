/* eslint-disable @next/next/no-img-element -- tiny static logo, shown before hydration */

/** Branded launch screen: shown on first load only, not on every navigation. */
export function SplashScreen({ label = "Loading your workspace" }: { label?: string }) {
  return (
    <div className="fixed inset-0 z-[80] flex flex-col items-center justify-center bg-canvas" role="status" aria-live="polite">
      <div className="flex animate-scale-in flex-col items-center">
        <img src="/brand-mark.png" alt="" width={203} height={256} className="h-16 w-auto" />
        <p className="mt-4 text-lg font-medium text-ink">Shaira&apos;s Paluwagan and Benta Slot</p>
        <p className="mt-1 text-[13px] text-muted">{label}</p>
        <div className="mt-6 h-1 w-40 overflow-hidden rounded-full bg-slate-200">
          <div className="skeleton h-full w-full !bg-primary/30" />
        </div>
      </div>
    </div>
  );
}
