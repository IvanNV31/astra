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
      persistSession: true, autoRefreshToken: true, detectSessionInUrl: false,
      storageKey: `astra-auth:${new URL(config.url).host}`,
    },
    global: {
      fetch: (input, init) => fetch(input, { ...init,
        signal: init?.signal ? AbortSignal.any([init.signal, AbortSignal.timeout(15000)]) : AbortSignal.timeout(15000) }),
    },
  });
  return client;
}
