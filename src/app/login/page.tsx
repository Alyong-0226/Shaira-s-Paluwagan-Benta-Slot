"use client";

import { AlertCircle, Eye, EyeOff, Lock, ShieldCheck } from "lucide-react";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Button, Callout, Field, Input } from "@/components/ui/primitives";
import { useStore } from "@/lib/store";

export default function LoginPage() {
  const { login, session } = useStore();
  const router = useRouter();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fieldErr, setFieldErr] = useState<{ u?: string; p?: string }>({});
  const [lockLeft, setLockLeft] = useState(0);

  useEffect(() => {
    if (session.status === "in") router.replace("/dashboard");
  }, [session.status, router]);

  useEffect(() => {
    if (lockLeft <= 0) return;
    const t = setTimeout(() => setLockLeft((n) => n - 1), 1000);
    return () => clearTimeout(t);
  }, [lockLeft]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const fe: typeof fieldErr = {};
    if (!username.trim()) fe.u = "Enter your username.";
    if (!password) fe.p = "Enter your password.";
    setFieldErr(fe);
    if (fe.u || fe.p) return;
    setBusy(true);
    setError(null);
    const r = await login(username, password);
    setBusy(false);
    if (r.ok) router.replace("/dashboard");
    else {
      setError(r.error);
      setPassword("");
      if (r.lockedFor) setLockLeft(r.lockedFor);
    }
  }

  return (
    <div className="flex min-h-dvh items-center justify-center bg-canvas px-4 py-10">
      <div className="w-full max-w-sm animate-fade-up">
        <div className="mb-6 flex flex-col items-center text-center">
          <Image src="/brand-logo.png" alt="Shaira's Paluwagan & Benta Slot" width={640} height={531} priority className="h-auto w-48" />
          <h1 className="sr-only">Shaira&apos;s Paluwagan and Benta Slot</h1>
          <p className="mt-3 text-sm text-muted">Admin sign in</p>
        </div>
        <form onSubmit={submit} className="rounded-2xl border border-line bg-white p-6 shadow-card" noValidate>
          {session.reason === "expired" && !error && (
            <Callout tone="warning" icon={AlertCircle} className="mb-4">
              Your session has expired. Please log in again to continue.
            </Callout>
          )}
          {error && (
            <Callout tone="error" icon={AlertCircle} className="mb-4">
              {lockLeft > 0 ? `Too many failed attempts. Try again in ${lockLeft} seconds.` : error}
            </Callout>
          )}
          <div className="space-y-4">
            <Field label="Username" required error={fieldErr.u} htmlFor="u">
              <Input id="u" autoComplete="username" value={username} onChange={(e) => setUsername(e.target.value)} invalid={!!fieldErr.u} autoFocus />
            </Field>
            <Field label="Password" required error={fieldErr.p} htmlFor="p">
              <div className="relative">
                <Input
                  id="p"
                  type={show ? "text" : "password"}
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="pr-10"
                  invalid={!!fieldErr.p}
                />
                <button
                  type="button"
                  onClick={() => setShow((s) => !s)}
                  className="absolute top-1/2 right-2 -translate-y-1/2 rounded p-1 text-muted hover:text-ink"
                  aria-label={show ? "Hide password" : "Show password"}
                >
                  {show ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                </button>
              </div>
            </Field>
            <Button type="submit" className="w-full" size="lg" icon={Lock} loading={busy} loadingText="Signing in…" disabled={lockLeft > 0}>
              Sign in
            </Button>
          </div>
          <p className="mt-4 flex items-center justify-center gap-1.5 text-xs text-muted">
            <ShieldCheck className="size-3.5" /> Admin access only. Members and buyers do not log in.
          </p>
        </form>
      </div>
    </div>
  );
}
