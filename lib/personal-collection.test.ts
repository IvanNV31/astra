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

function transport(getSession: () => Promise<unknown>) {
  const writes: string[] = [];
  const read = {
    select() { return this; }, eq() { return this; }, order() { return this; }, range() { return this; }, setHeader() { return this; },
    abortSignal() { return Promise.resolve({ data: [], error: null }); },
  };
  const client = { auth: { getSession }, from: () => read,
    rpc: (name: string) => name === "get_list_access" ? { setHeader() { return this; }, abortSignal() { return Promise.resolve({ data: { invitations: [], members: [] }, error: null }); } } : ({ setHeader(_name: string, value: string) { writes.push(value); return Promise.resolve({ error: null }); } }),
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
