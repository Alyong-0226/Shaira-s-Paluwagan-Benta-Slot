import { SearchX } from "lucide-react";
import Link from "next/link";

export default function NotFound() {
  return (
    <div className="flex min-h-dvh items-center justify-center bg-canvas px-4">
      <div className="text-center">
        <span className="mx-auto inline-flex size-14 items-center justify-center rounded-2xl bg-slate-100 text-muted">
          <SearchX className="size-7" strokeWidth={1.75} />
        </span>
        <h1 className="mt-4 text-lg font-medium text-ink">Page not found</h1>
        <p className="mt-1 text-sm text-muted">The page you opened does not exist.</p>
        <Link href="/dashboard" className="mt-5 inline-flex h-10 items-center rounded-lg bg-primary px-4 text-sm font-medium text-white transition hover:bg-primary-600">
          Go to dashboard
        </Link>
      </div>
    </div>
  );
}
