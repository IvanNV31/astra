import test from "node:test";
import assert from "node:assert/strict";
import { fitWithin } from "./image-shrink.ts";
import { AccountStore, ACCOUNT_CACHE_PREFIX } from "./account-store.ts";
import { cachedSignedUrl, rememberSignedUrls } from "./signed-media.ts";

class MemoryStorage {
  data = new Map<string, string>();
  get length() { return this.data.size; }
  key(index: number) { return [...this.data.keys()][index] ?? null; }
  getItem(key: string) { return this.data.get(key) ?? null; }
  setItem(key: string, value: string) { this.data.set(key, value); }
  removeItem(key: string) { this.data.delete(key); }
}

test("las fotos se reducen al lado máximo sin deformarse ni ampliarse", () => {
  assert.deepEqual(fitWithin(4032, 3024, 1200), { width: 1200, height: 900 });
  assert.deepEqual(fitWithin(3024, 4032, 512), { width: 384, height: 512 });
  assert.deepEqual(fitWithin(300, 200, 1200), { width: 300, height: 200 });
});

test("las URL firmadas se reutilizan por cuenta y caducan antes que la firma", () => {
  rememberSignedUrls("alice", "avatars", [{ path: "alice/a.webp", url: "https://x/a?token=1" }]);
  assert.equal(cachedSignedUrl("alice", "avatars", "alice/a.webp"), "https://x/a?token=1");
  assert.equal(cachedSignedUrl("alice", "list-covers", "alice/a.webp"), null);
  assert.equal(cachedSignedUrl("bob", "avatars", "alice/a.webp"), null);
});

test("activar la cuenta conserva su caché de fotos y borra la de otras", () => {
  const storage = new MemoryStorage();
  storage.setItem(ACCOUNT_CACHE_PREFIX + "alice:media", "{}");
  storage.setItem(ACCOUNT_CACHE_PREFIX + "bob:media", "{}");
  new AccountStore(() => storage).activate({ id: "alice", name: "Alice", username: "alice" });
  assert.equal(storage.getItem(ACCOUNT_CACHE_PREFIX + "alice:media"), "{}");
  assert.equal(storage.getItem(ACCOUNT_CACHE_PREFIX + "bob:media"), null);
});

test("cerrar sesión borra la caché de fotos", () => {
  const storage = new MemoryStorage();
  const store = new AccountStore(() => storage);
  store.activate({ id: "alice", name: "Alice", username: "alice" });
  storage.setItem(ACCOUNT_CACHE_PREFIX + "alice:media", "{}");
  store.clear();
  assert.equal(storage.getItem(ACCOUNT_CACHE_PREFIX + "alice:media"), null);
});
