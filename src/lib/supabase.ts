"use client";

import { createClient, type SupabaseClient } from "@supabase/supabase-js";

/** Username typed on the login page ("admin") is mapped to this login email in Supabase Auth. */
export const LOGIN_DOMAIN = "shairaspaluwagan.app";
export const toLoginEmail = (username: string) => {
  const u = username.trim().toLowerCase();
  return u.includes("@") ? u : `${u}@${LOGIN_DOMAIN}`;
};

let client: SupabaseClient | null = null;

/**
 * Browser Supabase client. The session lives in sessionStorage (cleared when
 * the tab closes), never localStorage, following the project's security rules.
 */
export function supabase(): SupabaseClient {
  if (client) return client;
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key) throw new Error("Supabase is not configured. Set NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY.");
  client = createClient(url, key, {
    auth: {
      storage: typeof window !== "undefined" ? window.sessionStorage : undefined,
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: false,
    },
  });
  return client;
}
