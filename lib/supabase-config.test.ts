import { test } from "node:test";
import assert from "node:assert/strict";
import { isPublicSupabaseKey, publicSupabaseConfig } from "./supabase-config.ts";

test("browser configuration accepts publicable keys and local anon keys only", () => {
  const jwt = (role: string) => `header.${btoa(JSON.stringify({ role }))}.signature`;
  assert.ok(isPublicSupabaseKey("sb_publishable_test"));
  assert.ok(isPublicSupabaseKey(jwt("anon")));
  assert.ok(!isPublicSupabaseKey("sb_secret_test"));
  assert.ok(!isPublicSupabaseKey(jwt("service_role")));
  assert.ok(!isPublicSupabaseKey("malformed"));
});
test("missing config, credential URLs and insecure non-local URLs fail closed", () => {
  assert.equal(publicSupabaseConfig(undefined, undefined), null);
  assert.equal(publicSupabaseConfig("http://example.test", "sb_publishable_test"), null);
  assert.equal(publicSupabaseConfig("https://user:password@example.test", "sb_publishable_test"), null);
  assert.equal(publicSupabaseConfig("https://example.test/?secret=bad", "sb_publishable_test"), null);
  assert.ok(publicSupabaseConfig("http://127.0.0.1:54321", "sb_publishable_test"));
  assert.ok(publicSupabaseConfig("https://project.supabase.co", "sb_publishable_test"));
});
