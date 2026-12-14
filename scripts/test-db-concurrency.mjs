// AST-006/018/019: concurrent membership and personal-collection invariants.
// Uses only the local container created by `npm run db:start`; no remote credentials.
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { readFileSync } from "node:fs";
import ts from "typescript";
import { randomUUID } from "node:crypto";

const config = ts.parseConfigFileTextToJson("config.jsonc", readFileSync(new URL("../supabase/config.jsonc", import.meta.url), "utf8"));
if (config.error || !/^[A-Za-z0-9_-]+$/.test(config.config?.project_id ?? "")) throw new Error("Invalid local Supabase project_id");
const container = "supabase_db_" + config.config.project_id;

function sql(query, { marker, onMarker } = {}) {
  return new Promise((resolve, reject) => {
    const child = spawn("docker", ["exec", "-i", container, "psql",
      "-X", "-U", "postgres", "-d", "postgres", "-v", "ON_ERROR_STOP=1", "-t", "-A", "-q"],
    { stdio: ["pipe", "pipe", "pipe"], timeout: 15000 });
    let stdout = "", stderr = "", notified = false;
    child.on("error", reject);
    child.stdout.on("data", chunk => {
      stdout += chunk;
      if (marker && !notified && stdout.includes(marker)) { notified = true; onMarker(); }
    });
    child.stderr.on("data", chunk => { stderr += chunk; });
    child.on("close", code => resolve({ code, stdout, stderr }));
    child.stdin.on("error", reject);
    child.stdin.end(query);
  });
}

for (const isolation of ["read committed", "repeatable read"]) {
  for (const ratingFirst of [true, false]) {
    const user = randomUUID(), title = randomUUID();
    const externalId = 1000000000 + Math.floor(Math.random() * 500000000);
    let created = false;
    try {
      const setup = await sql(`begin;
        insert into auth.users(id) values('${user}');
        insert into public.titles(id,provider,external_id,media_type,rating_mode,name)
          values('${title}','tmdb','${externalId}','movie','title','Watchlist concurrency fixture');
        insert into public.collection_states(user_id,title_id,is_following)
          values('${user}','${title}',true);
        commit;`);
      assert.equal(setup.code, 0, setup.stderr); created = true;
      const rating = `select public.set_personal_rating('${title}',null,4.5);`;
      const watchlist = `update public.collection_states set in_watchlist=true where user_id='${user}' and title_id='${title}';`;
      const transaction = query => `begin isolation level ${isolation};
        set local request.jwt.claim.sub='${user}'; set local role authenticated;
        ${query} commit;`;
      let competing;
      const first = await sql(transaction(`${ratingFirst ? rating : watchlist}
        select 'astra-personal-lock-held'; select pg_sleep(1);`), {
        marker: "astra-personal-lock-held",
        onMarker() { competing = sql(transaction(ratingFirst ? watchlist : rating)); },
      });
      assert.equal(first.code, 0, first.stderr); assert.ok(competing, "First write must hold the account lock");
      const second = await competing;
      if (isolation === "repeatable read") {
        assert.notEqual(second.code, 0, "Stale REPEATABLE READ transaction cannot commit");
        assert.match(second.stderr, /could not serialize access/);
        const retried = await sql(transaction(ratingFirst ? watchlist : rating));
        assert.equal(retried.code, 0, retried.stderr);
      } else assert.equal(second.code, 0, second.stderr);
      const state = await sql(`select r.score,c.in_watchlist,c.is_following
        from public.collection_states c join public.ratings r using(user_id,title_id)
        where c.user_id='${user}' and c.title_id='${title}';`);
      assert.equal(state.code, 0, state.stderr);
      assert.equal(state.stdout.trim(), "4.5|f|t", "Both write orders preserve rating, exclude Por ver and retain following");
      console.log(`PASS: ${ratingFirst ? "rating" : "watchlist"} first under ${isolation}`);
    } finally {
      if (created) {
        const cleanup = await sql(`begin; delete from auth.users where id='${user}';
          delete from public.titles where id='${title}'; commit;`);
        assert.equal(cleanup.code, 0, cleanup.stderr);
      }
    }
  }
}

for (const isolation of ["read committed", "repeatable read"]) {
  const users = Array.from({ length: 6 }, () => randomUUID());
  const list = randomUUID();
  let created = false;
  try {
    const setup = await sql(`begin;
      insert into auth.users (id) values ${users.map(id => `('${id}')`).join(",")};
      insert into public.lists (id, owner_id, name) values ('${list}', '${users[0]}', 'Concurrency fixture');
      insert into public.list_members (list_id,user_id,status) values
        ${users.slice(1).map((id, i) => `('${list}','${id}','${i < 3 ? "active" : "invited"}')`).join(",")};
      commit;`);
    assert.equal(setup.code, 0, setup.stderr);
    created = true;
    let second;
    const first = sql(`begin isolation level ${isolation};
      set local request.jwt.claim.sub = '${users[4]}';
      set local role authenticated;
      update public.list_members set status='active' where list_id='${list}' and user_id='${users[4]}';
      select 'astra-lock-held';
      select pg_sleep(1);
      commit;`, {
      marker: "astra-lock-held",
      onMarker() {
        second = sql(`begin isolation level ${isolation};
          set local request.jwt.claim.sub = '${users[5]}';
          set local role authenticated;
          update public.list_members set status='active' where list_id='${list}' and user_id='${users[5]}';
          commit;`);
      },
    });
    const firstResult = await first;
    assert.equal(firstResult.code, 0, firstResult.stderr);
    assert.ok(second, "First transaction must acquire its lock before starting the competing request");
    const secondResult = await second;
    assert.notEqual(secondResult.code, 0, "Competing sixth participant must not commit");
    assert.match(secondResult.stderr, isolation === "read committed"
      ? /at most five active participants/ : /could not serialize access/);
    const counts = await sql(`select count(*) filter(where status='active'), count(*) filter(where status='invited')
      from public.list_members where list_id='${list}';`);
    assert.equal(counts.code, 0, counts.stderr);
    assert.equal(counts.stdout.trim(), "4|1", "Exactly four members plus owner, one invitation pending");
    console.log(`PASS: concurrent acceptance under ${isolation}`);
  } finally {
    if (created) {
      const cleanup = await sql(`delete from auth.users where id in (${users.map(id => `'${id}'`).join(",")});`);
      assert.equal(cleanup.code, 0, cleanup.stderr);
    }
  }
}

// AST-028: two requests for the same exact handle never duplicate a membership.
for (const isolation of ["read committed", "repeatable read"]) {
  const owner = randomUUID(), member = randomUUID(), list = randomUUID();
  const handle = `qa_${member.replaceAll("-", "").slice(0, 12)}`;
  try {
    const setup = await sql(`insert into auth.users(id,raw_user_meta_data) values
      ('${owner}','{}'),('${member}','{"username":"${handle}"}');
      insert into public.lists(id,owner_id,name) values('${list}','${owner}','Invite concurrency');`);
    assert.equal(setup.code, 0, setup.stderr);
    const transaction = suffix => `begin isolation level ${isolation}; set local request.jwt.claim.sub='${owner}';
      set local role authenticated; select public.invite_to_list('${list}','${handle}','editor'); ${suffix} commit;`;
    let competing;
    const first = await sql(transaction("select 'astra-invite-held'; select pg_sleep(1);"), {
      marker: "astra-invite-held", onMarker() { competing = sql(transaction("")); },
    });
    assert.equal(first.code, 0, first.stderr); assert.ok(competing);
    const second = await competing;
    if (second.code !== 0) {
      assert.match(second.stderr, /could not serialize access/);
      const retry = await sql(transaction("")); assert.equal(retry.code, 0, retry.stderr);
    }
    const count = await sql(`select count(*) from public.list_members where list_id='${list}';`);
    assert.equal(count.stdout.trim(), "1");
    console.log(`PASS: concurrent duplicate invitations under ${isolation}`);
  } finally {
    const cleanup = await sql(`delete from auth.users where id in ('${owner}','${member}');`);
    assert.equal(cleanup.code, 0, cleanup.stderr);
  }
}

// AST-058: competing episodes must derive the mean after serializing both changes.
for (const isolation of ["read committed", "repeatable read"]) {
  const user = randomUUID(), title = randomUUID(), season = randomUUID();
  const external = String(1500000000 + Math.floor(Math.random() * 10000000));
  try {
    const setup = await sql(`begin;
      insert into auth.users(id) values('${user}');
      insert into public.titles(id,provider,external_id,media_type,rating_mode,name)
        values('${title}','tmdb','${external}','series','season','Episode concurrency fixture');
      insert into public.title_seasons(id,title_id,provider,external_id,season_number,name)
        values('${season}','${title}','tmdb','${external}',1,'Season 1');
      commit;`);
    assert.equal(setup.code, 0, setup.stderr);
    const transaction = (episode, score, pause = "") => `begin isolation level ${isolation};
      set local request.jwt.claim.sub='${user}'; set local role authenticated;
      select public.set_episode_rating('${title}','${season}',${episode},${score});
      ${pause} commit;`;
    let competing;
    const first = await sql(transaction(1, 4, "select 'astra-episode-held'; select pg_sleep(1);"), {
      marker: "astra-episode-held", onMarker() { competing = sql(transaction(2, 5)); },
    });
    assert.equal(first.code, 0, first.stderr); assert.ok(competing);
    const second = await competing;
    if (second.code !== 0) {
      assert.match(second.stderr, /could not serialize access/);
      const retry = await sql(transaction(2, 5)); assert.equal(retry.code, 0, retry.stderr);
    }
    const result = await sql(`select score from public.ratings where user_id='${user}' and title_id='${title}' and season_id='${season}';`);
    assert.equal(Number(result.stdout.trim()), 4.5);
    console.log("PASS: concurrent episode means under " + isolation);
  } finally {
    const cleanup = await sql(`delete from auth.users where id='${user}'; delete from public.titles where id='${title}';`);
    assert.equal(cleanup.code, 0, cleanup.stderr);
  }
}
