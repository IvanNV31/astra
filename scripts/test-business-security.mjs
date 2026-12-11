// AST-020: authorization matrix over real local Auth + PostgREST, no hosted data.
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { spawnSync } from "node:child_process";
import { createClient } from "@supabase/supabase-js";
const status = spawnSync("supabase", ["status", "-o", "json"], { encoding: "utf8", timeout: 20000 });
if (status.status !== 0) throw new Error("Start local Auth before the business/security checks.");
const settings = JSON.parse(status.stdout), url = settings.API_URL;
if (!url || !["localhost", "127.0.0.1"].includes(new URL(url).hostname)) throw new Error("Refusing hosted test target.");
const publicKey = settings.PUBLISHABLE_KEY || settings.ANON_KEY;
const options = { auth: { persistSession: false, autoRefreshToken: false } };
const admin = createClient(url, settings.SERVICE_ROLE_KEY || settings.SECRET_KEY, options);
const accounts = [], titles = [];
const listId = randomUUID();
const ok = result => { assert.equal(result.error, null); return result.data; };
const check = async (name, action) => { await action(); console.log("PASS: " + name); };
let count = 0;
async function scenario(name, action) { await check(name, action); count++; }
const external = 1850000000 + Math.floor(Math.random() * 10000000);
try {
  for (const role of ["owner", "editor", "viewer", "outsider", "pending"]) {
    const suffix = randomUUID().replaceAll("-", "").slice(0, 12), email = "security-" + suffix + "@example.test", password = "QA-" + randomUUID() + "-A1!";
    const user = ok(await admin.auth.admin.createUser({ email, password, email_confirm: true, user_metadata: { username: "sec_" + suffix } })).user;
    const account = { role, id: user.id, client: createClient(url, publicKey, options) };
    accounts.push(account);
    ok(await account.client.auth.signInWithPassword({ email, password }));
  }
  const [owner, editor, viewer, outsider, pending] = accounts;
  for (let index = 0; index < 4; index++) {
    const series = index === 1;
    const item = { provider: "tmdb", mediaType: series ? "series" : "movie", externalId: String(external + index), name: "AST-020 fixture " + index,
      genres: ["Drama"], seasons: series ? [1, 2].map(number => ({ externalId: String(external + 10 + number), number, name: "Season " + number, episodeCount: 8 })) : [] };
    titles.push({ ...ok(await admin.rpc("register_catalog_title", { p_item: item })), item });
  }
  const [movie, series, empty, outsideList] = titles;
  ok(await owner.client.rpc("create_personal_list", { p_id: listId, p_name: "AST-020 scoped comparison", p_description: "", p_titles: [movie.id, series.id, empty.id] }));
  for (const account of [editor, viewer, pending]) {
    const profile = ok(await admin.from("profiles").select("username").eq("id", account.id).single());
    ok(await owner.client.rpc("invite_to_list", { p_list: listId, p_username: profile.username, p_role: account === editor ? "editor" : "viewer" }));
    if (account !== pending) ok(await account.client.from("list_members").update({ status: "active" }).eq("list_id", listId).eq("user_id", account.id));
  }
  const detail = async account => ok(await account.client.rpc("get_list_detail", { p_list: listId }));
  const opinion = (data, id) => data.titles.find(row => row.id === id);
  const rate = async (account, title, score, season) => ok(await account.client.rpc("set_personal_rating", { p_title: title, p_score: score, p_season: season ?? null }));
  await scenario("real Auth clients preserve all nine half-star scores and reject invalid values without rounding", async () => {
    for (let score = 1; score <= 5; score += .5) {
      await rate(owner, movie.id, score);
      assert.equal(ok(await owner.client.from("ratings").select("score").eq("title_id", movie.id).single()).score, score);
    }
    for (const score of [-1, 0, .5, 1.25, 5.5, 6]) assert.ok((await owner.client.rpc("set_personal_rating", { p_title: movie.id, p_score: score })).error);
    assert.equal(ok(await owner.client.from("ratings").select("score").eq("title_id", movie.id).single()).score, 5);
  });
  await scenario("comparison excludes absent notes, outsiders, pending invitations and titles outside the list", async () => {
    await rate(owner, movie.id, 4); await rate(editor, movie.id, 2);
    await rate(outsider, movie.id, 1); await rate(pending, movie.id, 5); await rate(owner, outsideList.id, 5);
    for (const account of [owner, editor, viewer]) {
      const result = await detail(account);
      assert.equal(result.participants.length, 3); assert.equal(result.titles.length, 3);
      assert.deepEqual([opinion(result, movie.id).average, opinion(result, movie.id).difference, opinion(result, movie.id).rated_count], [3, 2, 2]);
      assert.deepEqual([opinion(result, empty.id).average, opinion(result, empty.id).difference, opinion(result, empty.id).rated_count], [null, null, 0]);
      assert.equal(opinion(result, outsideList.id), undefined);
      assert.deepEqual(ok(await account.client.from("ratings").select("user_id").neq("user_id", account.id)), []);
      assert.deepEqual(ok(await account.client.from("profiles").select("id").neq("id", account.id)), []);
    }
  });
  await scenario("season averages weight each person once; deletion and unanimity retain their meaning", async () => {
    await rate(owner, series.id, 1, series.seasons[0].id); await rate(owner, series.id, 5, series.seasons[1].id);
    await rate(editor, series.id, 5, series.seasons[0].id);
    assert.equal(opinion(await detail(viewer), series.id).average, 4);
    await rate(owner, series.id, null, series.seasons[1].id);
    assert.equal(opinion(await detail(viewer), series.id).average, 3);
    await rate(editor, movie.id, 4);
    assert.equal(opinion(await detail(viewer), movie.id).difference, 0);
    await rate(editor, movie.id, null);
    assert.deepEqual([opinion(await detail(viewer), movie.id).average, opinion(await detail(viewer), movie.id).rated_count], [4, 1]);
    await rate(owner, movie.id, null);
    assert.equal(opinion(await detail(viewer), movie.id).average, null);
  });
  await scenario("owner and editor change content; viewer, outsider and pending account cannot", async () => {
    ok(await editor.client.rpc("set_list_item", { p_list: listId, p_title: outsideList.id, p_selected: true }));
    ok(await owner.client.rpc("set_list_item", { p_list: listId, p_title: outsideList.id, p_selected: false }));
    for (const account of [viewer, outsider, pending]) assert.ok((await account.client.rpc("set_list_item", { p_list: listId, p_title: outsideList.id, p_selected: true })).error);
  });
  await scenario("outsiders and pending accounts cannot enumerate shared titles, counters or opinions", async () => {
    for (const account of [outsider, pending]) {
      assert.ok((await account.client.rpc("get_list_detail", { p_list: listId })).error);
      for (const table of ["lists", "list_items", "list_updates"]) assert.deepEqual(ok(await account.client.from(table).select("*").eq(table === "lists" ? "id" : "list_id", listId)), []);
    }
    const anon = createClient(url, publicKey, options);
    assert.ok((await anon.rpc("get_list_detail", { p_list: listId })).error);
    assert.ok((await anon.rpc("set_personal_rating", { p_title: movie.id, p_score: 5 })).error);
  });
  await scenario("no account can transfer ownership, forge another user's rating or escalate its membership", async () => {
    for (const account of [owner, editor, viewer, outsider]) {
      const before = ok(await admin.from("lists").select("owner_id").eq("id", listId).single());
      const transfer = await account.client.from("lists").update({ owner_id: outsider.id }).eq("id", listId);
      assert.ok(transfer.error);
      assert.deepEqual(ok(await admin.from("lists").select("owner_id").eq("id", listId).single()), before);
    }
    assert.ok((await outsider.client.from("list_members").insert({ list_id: listId, user_id: outsider.id, role: "editor", status: "active" })).error);
    const elevated = await viewer.client.from("list_members").update({ role: "editor" }).eq("list_id", listId).eq("user_id", viewer.id);
    assert.ok(elevated.error || !elevated.data);
    assert.equal(ok(await admin.from("list_members").select("role").eq("list_id", listId).eq("user_id", viewer.id).single()).role, "viewer");
    assert.ok((await viewer.client.from("ratings").insert({ user_id: owner.id, title_id: movie.id, score: 5 })).error);
    for (const account of [editor, viewer, outsider]) assert.ok((await account.client.rpc("invite_to_list", { p_list: listId, p_username: "nobody", p_role: "editor" })).error);
  });
  await scenario("foreign rating updates and deletions cannot alter an existing personal score", async () => {
    for (const account of [viewer, outsider]) {
      assert.deepEqual(ok(await account.client.from("ratings").update({ score: 5 }).eq("user_id", owner.id).eq("title_id", series.id).select("id")), []);
      assert.deepEqual(ok(await account.client.from("ratings").delete().eq("user_id", owner.id).eq("title_id", series.id).select("id")), []);
    }
    assert.equal(ok(await admin.from("ratings").select("score").eq("user_id", owner.id).eq("title_id", series.id).single()).score, 1);
  });
  await scenario("revocation immediately removes reads, writes and comparison access", async () => {
    ok(await owner.client.from("list_members").delete().eq("list_id", listId).eq("user_id", editor.id));
    assert.ok((await editor.client.rpc("get_list_detail", { p_list: listId })).error);
    assert.ok((await editor.client.rpc("set_list_item", { p_list: listId, p_title: outsideList.id, p_selected: true })).error);
    assert.deepEqual(ok(await editor.client.from("list_items").select("*").eq("list_id", listId)), []);
  });
  console.log(count + " business/security integration checks passed over real local HTTP clients.");
} finally {
  for (const account of accounts) { await account.client.auth.signOut(); ok(await admin.auth.admin.deleteUser(account.id)); }
  if (titles.length) ok(await admin.from("titles").delete().in("id", titles.map(row => row.id)));
}
