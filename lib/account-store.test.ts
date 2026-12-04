import { test } from "node:test";
import assert from "node:assert/strict";
import { AccountStore, ACCOUNT_CACHE_PREFIX, type AccountStorage } from "./account-store.ts";
import { STORAGE_KEY } from "./wireframe-state.ts";

class MemoryStorage implements AccountStorage {
  values = new Map<string, string>();
  get length() { return this.values.size; }
  key(index: number) { return [...this.values.keys()][index] ?? null; }
  getItem(key: string) { return this.values.get(key) ?? null; }
  setItem(key: string, value: string) { this.values.set(key, value); }
  removeItem(key: string) { this.values.delete(key); }
}
const alice = { id: "alice", name: "Ana", username: "ana" };
const bob = { id: "bob", name: "Bruno", username: "bruno" };
test("an anonymous preview cannot write to storage", () => {
  const storage = new MemoryStorage(), store = new AccountStore(() => storage);
  assert.equal(store.dispatch({ type: "create-list", id: "private", name: "Private", description: "" }), false);
  assert.equal(storage.length, 0);
});
test("restoring the same account keeps its preview but never trusts cached identity", () => {
  const storage = new MemoryStorage(), store = new AccountStore(() => storage);
  store.activate(alice);
  store.dispatch({ type: "create-list", id: "private", name: "Only Alice", description: "" });
  store.dispatch({ type: "preferences", value: { name: "Cached impostor", username: "impostor", theme: "dark" } });
  const restored = new AccountStore(() => storage); restored.activate(alice);
  assert.equal(restored.getSnapshot().preferences.name, "Ana");
  assert.equal(restored.getSnapshot().preferences.theme, "dark");
  assert.ok(restored.getSnapshot().lists.some(list => list.id === "private"));
});
test("account switching removes the old cache and does not transfer private lists", () => {
  const storage = new MemoryStorage(), store = new AccountStore(() => storage);
  store.activate(alice);
  store.dispatch({ type: "create-list", id: "private", name: "Only Alice", description: "" });
  store.activate(bob);
  assert.ok(!store.getSnapshot().lists.some(list => list.id === "private"));
  assert.equal(store.getSnapshot().preferences.name, "Bruno");
  assert.equal(storage.getItem(ACCOUNT_CACHE_PREFIX + "alice"), null);
});
test("initial activation removes another account's old cache without reading it", () => {
  const storage = new MemoryStorage(), store = new AccountStore(() => storage);
  storage.setItem(ACCOUNT_CACHE_PREFIX + "alice", "old private data");
  store.activate(bob);
  assert.equal(storage.getItem(ACCOUNT_CACHE_PREFIX + "alice"), null);
  assert.equal(store.getSnapshot().preferences.username, "bruno");
});
test("logout clears legacy and scoped caches while preserving unrelated storage and auth tokens", () => {
  const storage = new MemoryStorage(), store = new AccountStore(() => storage);
  storage.setItem(STORAGE_KEY, "legacy");
  storage.setItem("unrelated", "keep"); storage.setItem("astra-auth:local", "session");
  store.activate(alice); store.dispatch({ type: "favorite", id: "dune" }); store.clear();
  assert.equal(storage.getItem(STORAGE_KEY), null);
  assert.equal(storage.getItem(ACCOUNT_CACHE_PREFIX + "alice"), null);
  assert.equal(storage.getItem("unrelated"), "keep");
  assert.equal(storage.getItem("astra-auth:local"), "session");
});
test("blocked storage still clears private memory and rejects anonymous writes", () => {
  const store = new AccountStore(() => { throw new Error("Storage blocked"); });
  store.activate(alice);
  assert.equal(store.dispatch({ type: "create-list", id: "private", name: "Only Alice", description: "" }), false);
  store.clear();
  assert.ok(!store.getSnapshot().lists.some(list => list.id === "private"));
  assert.equal(store.dispatch({ type: "favorite", id: "dune" }), false);
});
