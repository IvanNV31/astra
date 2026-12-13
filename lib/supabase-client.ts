"use client";

import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "./database.types";
import { publicSupabaseConfig } from "./supabase-config";

let client: SupabaseClient<Database> | undefined;
export function getSupabaseClient(): SupabaseClient<Database> | null {
  if (typeof window === "undefined") return null;
  const config = publicSupabaseConfig(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY);
  if (!config) return null;
  client ??= createClient<Database>(config.url, config.publishableKey, {
    auth: {
      persistSession: true, autoRefreshToken: true, detectSessionInUrl: true,
      storageKey: `astra-auth:${new URL(config.url).host}`,
    },
    global: {
      fetch: (input, init) => {
        const path = new URL(typeof input === "string" ? input : input instanceof URL ? input.href : input.url).pathname;
        const timeout = AbortSignal.timeout(path === "/functions/v1/recommendations" ? 45000 : 15000);
        return fetch(input, { ...init, signal: init?.signal ? AbortSignal.any([init.signal, timeout]) : timeout });
      },
    },
  });
  return client;
}

// Recovery tokens stay in memory and never activate the application's normal session.
export function createRecoveryClient(): SupabaseClient<Database> | null {
  if (typeof window === "undefined") return null;
  const config = publicSupabaseConfig(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY);
  if (!config) return null;
  return createClient<Database>(config.url, config.publishableKey, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false,
      storageKey: "astra-recovery:" + new URL(config.url).host },
    global: { fetch: (input, init) => {
      const timeout = AbortSignal.timeout(15000);
      return fetch(input, { ...init, signal: init?.signal ? AbortSignal.any([init.signal, timeout]) : timeout });
    } },
  });
}
