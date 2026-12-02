import type { NextConfig } from "next";
import { isPublicSupabaseKey } from "./lib/supabase-config.ts";

// Explicit aliases support server-style names without ever exporting other environment values.
const publicUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || process.env.SUPABASE_URL;
const publicKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || process.env.SUPABASE_PUBLISHABLE_KEY;
if (publicKey && !isPublicSupabaseKey(publicKey)) throw new Error("Supabase browser configuration requires a publishable or anon key");

const nextConfig: NextConfig = {
  output: "export",
  images: { unoptimized: true },
  devIndicators: false,
  outputFileTracingRoot: process.cwd(),
  turbopack: { root: process.cwd() },
  env: {
    NEXT_PUBLIC_SUPABASE_URL: publicUrl ?? "",
    NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: publicKey ?? "",
  },
};

export default nextConfig;
