import type { NextConfig } from "next";
import { isPublicSupabaseKey } from "./lib/supabase-config.ts";

// Explicit aliases support server-style names without ever exporting other environment values.
const publicUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || process.env.SUPABASE_URL;
const publicKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || process.env.SUPABASE_PUBLISHABLE_KEY;
if (publicKey && !isPublicSupabaseKey(publicKey)) throw new Error("Supabase browser configuration requires a publishable or anon key");
// AST-058: only the public VAPID key reaches the browser; the private key lives in the Edge Function.
const vapidKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY ?? "";
if (vapidKey && !/^[A-Za-z0-9_-]{80,100}$/.test(vapidKey)) throw new Error("NEXT_PUBLIC_VAPID_PUBLIC_KEY must be a base64url VAPID public key");

const nextConfig: NextConfig = {
  output: "export",
  images: { unoptimized: true },
  devIndicators: false,
  outputFileTracingRoot: process.cwd(),
  turbopack: { root: process.cwd() },
  env: {
    NEXT_PUBLIC_SUPABASE_URL: publicUrl ?? "",
    NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: publicKey ?? "",
    NEXT_PUBLIC_VAPID_PUBLIC_KEY: vapidKey,
  },
};

export default nextConfig;
