import test from "node:test";
import assert from "node:assert/strict";
import { PersonalCollectionController, personalAverage, personalScore, validPersonalScore, selectPersonalTitles, type PersonalSnapshot } from "./personal-collection.ts";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "./database.types.ts";
test("personal average excludes pending units and rounds only at presentation", () => {
  assert.equal(personalAverage([]), null); assert.equal(personalScore(null), "Sin puntuar");
  assert.equal(personalAverage([{ score: 3.5 }]), 3.5);
  const mean = personalAverage([{ score: 3.5 }, { score: 5 }]);
  assert.equal(mean, 4.25); assert.equal(personalScore(mean), "4,3 / 5");
});

function transport(getSession: () => Promise<unknown>, write: () => Promise<{ error: unknown }> = async () => ({ error: null })) {
  const writes: string[] = [];
  const read = {
    select() { return this; }, eq() { return this; }, order() { return this; }, range() { return this; }, setHeader() { return this; },
    abortSignal() { return Promise.resolve({ data: [], error: null }); },
  };
  const client = { auth: { getSession }, from: () => read,
    rpc: (name: string) => name === "get_list_access" ? { setHeader() { return this; }, abortSignal() { return Promise.resolve({ data: { invitations: [], members: [] }, error: null }); } } : ({ setHeader(_name: string, value: string) { writes.push(value); return write(); } }),
  } as unknown as SupabaseClient<Database>;
  return { client, writes };
}
test("a collection cannot dispatch a write under a different account's session", async () => {
  let id = "account-a";
  const h = transport(async () => ({ data: { session: { user: { id }, access_token: "fixture" } }, error: null }));
  const controller = new PersonalCollectionController("account-a", h.client); await controller.refresh();
  id = "account-b";
  await controller.rate("title", null, 4.5);
  assert.deepEqual(h.writes, []); assert.equal(controller.getSnapshot().status, "error");
});
test("logout during session lookup cancels a pending write before dispatch", async () => {
  let release!: (value: unknown) => void;
  const gate = new Promise(resolve => { release = resolve; });
  let delayed = false;
  const h = transport(() => delayed ? gate : Promise.resolve({ data: { session: { user: { id: "account-a" }, access_token: "fixture-a" } }, error: null }));
  const controller = new PersonalCollectionController("account-a", h.client); await controller.refresh();
  delayed = true;
  const pending = controller.rate("title", null, 4.5); controller.dispose();
  release({ data: { session: { user: { id: "account-a" }, access_token: "fixture-a" } }, error: null });
  await pending; assert.deepEqual(h.writes, []); assert.equal(controller.getSnapshot().ratings.length, 0);
});
test("writes pin the originating session instead of using a later shared-client identity", async () => {
  const h = transport(async () => ({ data: { session: { user: { id: "account-a" }, access_token: "fixture-a" } }, error: null }));
  const controller = new PersonalCollectionController("account-a", h.client); await controller.refresh();
  await controller.rate("title", null, 4.5);
  assert.deepEqual(h.writes, ["Bearer fixture-a"]); assert.equal(controller.getSnapshot().notice, "Nota guardada");
});
test("only half stars from one to five are valid; removal is separate", () => {
  for (const value of [1,1.5,2,2.5,3,3.5,4,4.5,5]) assert.equal(validPersonalScore(value), true);
  for (const value of [0,0.5,-1,5.5,2.25,NaN,Infinity]) assert.equal(validPersonalScore(value), false);
});
test("collection combines accents, types and stable ordering without dropping equal-score titles", () => {
  const state = { titles: [{ id: "a", name: "Árbol", year: 2001, mediaType: "movie" }, { id: "b", name: "Bosque", year: null, mediaType: "series" }, { id: "c", name: "Árbol azul", year: 2020, mediaType: "anime" }],
    ratings: [{ title_id: "a", score: 5, updated_at: "2026-12-01" }, { title_id: "b", score: 5, updated_at: "2026-12-03" }, { title_id: "c", score: 3, updated_at: "2026-12-02" }] } as unknown as PersonalSnapshot;
  const ids = new Set(["a","b","c"]);
  const select = (query = "", kind = "all", sort = "recent") => selectPersonalTitles(state, ids, query, kind, sort).map(row => row.id);
  assert.deepEqual(select(), ["b","c","a"]); assert.deepEqual(select("arbol"), ["c","a"]);
  assert.deepEqual(select("arbol", "movie"), ["a"]); assert.deepEqual(select("", "all", "year"), ["c","a","b"]);
  assert.deepEqual(select("", "all", "rating"), ["a","b","c"]); assert.deepEqual(select("", "all", "title"), ["a","c","b"]);
});

test("a late read cannot replace an optimistic rating and failed writes keep retry visible", async () => {
  let ratings: unknown[] = [], hold = false, fail = false;
  let release!: () => void;
  const gate = new Promise<void>(resolve => { release = resolve; });
  const client = {
    auth: { getSession: async () => ({ data: { session: { user: { id: "account-a" }, access_token: "fixture" } }, error: null }) },
    from(table: string) {
      const captured = table === "ratings" ? [...ratings] : [];
      return { select() { return this; }, eq() { return this; }, in() { return this; }, order() { return this; }, range() { return this; }, setHeader() { return this; },
        async abortSignal() { if (hold && table === "ratings") await gate; return { data: captured, error: null }; } };
    },
    rpc(name: string) {
      return name === "get_list_access"
        ? { setHeader() { return this; }, abortSignal: async () => ({ data: { invitations: [], members: [] }, error: null }) }
        : { setHeader: async () => ({ error: fail ? { message: "private diagnostic" } : null }) };
    },
  } as unknown as SupabaseClient<Database>;
  const controller = new PersonalCollectionController("account-a", client);
  await controller.refresh();
  hold = true;
  const stale = controller.refresh();
  await new Promise(resolve => setTimeout(resolve, 0));
  await controller.rate("title", null, 4.5);
  release(); await stale;
  assert.equal(controller.getSnapshot().ratings[0]?.score, 4.5);
  hold = false;
  ratings = [{ id: "saved", user_id: "account-a", title_id: "title", season_id: null, score: 3.5 }];
  await controller.refresh();
  fail = true;
  await controller.rate("title", null, 5);
  assert.equal(controller.getSnapshot().ratings[0]?.score, 3.5);
  assert.equal(controller.getSnapshot().status, "error");
  assert.match(controller.getSnapshot().error, /No pudimos confirmar/);
  assert.doesNotMatch(controller.getSnapshot().error, /private diagnostic/);
  fail = false;
  await controller.refresh();
  assert.equal(controller.getSnapshot().status, "ready");
  assert.equal(controller.getSnapshot().error, "");
  controller.dispose();
});

test("a saved notice waits for the last queued rating to reach the server", async () => {
  const releases: ((value: { error: null }) => void)[] = [];
  const h = transport(async () => ({ data: { session: { user: { id: "account-a" }, access_token: "fixture" } }, error: null }),
    () => new Promise(resolve => { releases.push(resolve); }));
  const controller = new PersonalCollectionController("account-a", h.client); await controller.refresh();
  const first = controller.rate("title", null, 4), last = controller.rate("title", null, 5);
  await new Promise(resolve => setTimeout(resolve, 0));
  releases[0]({ error: null }); await first;
  assert.equal(controller.getSnapshot().notice, "");
  assert.equal(controller.getSnapshot().ratings[0]?.score, 5);
  await new Promise(resolve => setTimeout(resolve, 0));
  releases[1]({ error: null }); await last;
  assert.equal(controller.getSnapshot().notice, "Nota guardada");
  controller.dispose();
});

test("the last confirmed collection opens instantly from this device and is forgotten on sign-out", async () => {
  const { PersonalCollectionController, forgetCollectionCache } = await import("./personal-collection.ts");
  const store = new Map<string, string>();
  const previous = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
  Object.defineProperty(globalThis, "localStorage", { configurable: true, value: {
    getItem: (key: string) => store.get(key) ?? null, setItem: (key: string, value: string) => { store.set(key, value); },
    removeItem: (key: string) => { store.delete(key); }, key: (index: number) => [...store.keys()][index] ?? null, get length() { return store.size; } } });
  try {
    const rows = { titles: [], ratings: [{ title_id: "t1", season_id: null, score: 4, user_id: "u1", id: "r1", updated_at: "2026-12-13T00:00:00Z" }], episodes: [], states: [], favorites: [], memberships: [], lists: [], items: [], invitations: [], members: [] };
    store.set("astra-collection-cache-v1:u1", JSON.stringify({ userId: "u1", ...rows }));
    store.set("astra-collection-cache-v1:u2", JSON.stringify({ userId: "someone-else", ...rows }));
    const client = {} as never;
    const own = new PersonalCollectionController("u1", client).getSnapshot();
    assert.equal(own.status, "ready");
    assert.equal(own.ratings.length, 1);
    // A cache whose content belongs to another account is ignored.
    assert.equal(new PersonalCollectionController("u2", client).getSnapshot().status, "loading");
    store.set("astra-collection-cache-v1:u3", "{broken");
    assert.equal(new PersonalCollectionController("u3", client).getSnapshot().status, "loading");
    store.set("unrelated", "keep");
    forgetCollectionCache();
    assert.deepEqual([...store.keys()], ["unrelated"]);
  } finally {
    if (previous) Object.defineProperty(globalThis, "localStorage", previous); else delete (globalThis as { localStorage?: unknown }).localStorage;
  }
});


test("device cache never stores a rating that is still waiting for the server", async () => {
  const store = new Map<string, string>();
  const previous = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
  Object.defineProperty(globalThis, "localStorage", { configurable: true, value: {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => { store.set(key, value); },
  } });
  let release!: (value: { error: unknown }) => void;
  const h = transport(async () => ({ data: { session: { user: { id: "account-a" }, access_token: "fixture" } }, error: null }),
    () => new Promise(resolve => { release = resolve; }));
  const controller = new PersonalCollectionController("account-a", h.client);
  let pending: Promise<boolean> | undefined;
  try {
    await controller.refresh();
    await new Promise(resolve => setTimeout(resolve, 450));
    const confirmed = store.get("astra-collection-cache-v1:account-a");
    assert.ok(confirmed);
    pending = controller.rate("title", null, 5);
    await new Promise(resolve => setTimeout(resolve, 450));
    assert.equal(controller.getSnapshot().ratings[0]?.score, 5);
    assert.equal(store.get("astra-collection-cache-v1:account-a"), confirmed);
  } finally {
    release?.({ error: { message: "write rejected" } });
    await pending;
    controller.dispose();
    if (previous) Object.defineProperty(globalThis, "localStorage", previous);
    else delete (globalThis as { localStorage?: unknown }).localStorage;
  }
});
