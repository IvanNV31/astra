// AST-004: seed disposable users against the LOCAL stack only, then test real HTTP Auth.
import { spawnSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { createClient } from "@supabase/supabase-js";

function run(command, args, options = {}) {
  const result = spawnSync(command, args, { encoding: "utf8", timeout: 240000, ...options });
  if (result.error) throw result.error;
  if (result.status !== 0) throw new Error(`${command} failed (${result.status})${options.stdio === "inherit" ? "" : `: ${result.stderr}`}`);
  return result.stdout;
}

const output = JSON.parse(run("supabase", ["status", "-o", "json"]));
const url = output.API_URL;
if (!url || !["localhost", "127.0.0.1"].includes(new URL(url).hostname)) {
  throw new Error("Auth tests require the local Supabase stack; refusing a hosted target");
}
const publicKey = output.PUBLISHABLE_KEY || output.ANON_KEY;
const adminKey = output.SERVICE_ROLE_KEY || output.SECRET_KEY;
if (!publicKey || !adminKey) throw new Error("Local Supabase Auth keys are unavailable; run npm run auth:start");
const admin = createClient(url, adminKey, { auth: { persistSession: false, autoRefreshToken: false } });
const accounts = [];
const signupPrefix = `signup-${randomUUID().slice(0, 8)}-`;
async function cleanupRequest(operation) {
  for (let attempt = 0; attempt < 3; attempt++) {
    try { const result = await operation(); if (!result.error) return result; }
    catch { /* Local HTTP connections can close while services reconnect. */ }
    if (attempt < 2) await new Promise(resolve => setTimeout(resolve, 500 * (attempt + 1)));
  }
  throw new Error("Local Auth test cleanup failed after three attempts");
}
try {
  for (const [label, name] of [["a", "Ana QA"], ["b", "Bruno QA"], ["c", "Ángela Núñez"]]) {
    const suffix = randomUUID().replaceAll("-", "").slice(0, 12);
    const email = `astra-${label}-${suffix}@example.test`;
    const password = `Test-${randomUUID()}-A1!`;
    const { data, error } = await admin.auth.admin.createUser({ email, password, email_confirm: true,
      user_metadata: { username: `qa_${label}_${suffix}`, display_name: name } });
    if (error || !data.user) throw new Error(error?.message || "Could not seed local Auth user");
    accounts.push({ id: data.user.id, email, password, label });
  }
  // No privileged variable is exported to browser code. Only the local public key is bundled.
  const env = { ...process.env,
    NEXT_PUBLIC_SUPABASE_URL: url, NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: publicKey,
    ASTRA_AUTH_TESTS_LOCAL: "1", ASTRA_PORT: process.env.ASTRA_AUTH_TEST_PORT || "4174", ASTRA_LOCAL_AUTH_ADMIN_KEY: adminKey,
    ASTRA_SIGNUP_PREFIX: signupPrefix, ASTRA_MAILPIT_URL: output.MAILPIT_URL,
  };
  for (const account of accounts) {
    const prefix = `ASTRA_AUTH_${account.label.toUpperCase()}`;
    env[`${prefix}_ID`] = account.id; env[`${prefix}_EMAIL`] = account.email; env[`${prefix}_PASSWORD`] = account.password;
  }
  run("npm", ["run", "build"], { env, stdio: "inherit" });
  // The mobile + desktop suite exceeds four minutes in CI; keep each test's own timeout.
  run("playwright", ["test", ...process.argv.slice(2)], { env, stdio: "inherit", timeout: 900000 });
} finally {
  // Known IDs can be removed even when a temporary listing failure occurs.
  for (const account of accounts) {
    const files = await cleanupRequest(() => admin.storage.from("avatars").list(account.id,{limit:1000}));
    if (files.data.length) await cleanupRequest(() => admin.storage.from("avatars").remove(files.data.map(file => `${account.id}/${file.name}`)));
    await cleanupRequest(() => admin.auth.admin.deleteUser(account.id));
  }
  const signupIds = [];
  // Only this run's exact randomized namespace, including failed browser tests.
  for (let page = 1; ; page++) {
    const result = await cleanupRequest(() => admin.auth.admin.listUsers({ page, perPage: 1000 }));
    for (const user of result.data.users) {
      if (user.email?.startsWith(signupPrefix) && user.email.endsWith("@example.test")) signupIds.push(user.id);
    }
    if (result.data.users.length < 1000) break;
  }
  for (const id of signupIds) await cleanupRequest(() => admin.auth.admin.deleteUser(id));
}
