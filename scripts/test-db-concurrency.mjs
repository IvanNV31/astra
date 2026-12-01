// AST-006: concurrent acceptance must never admit a sixth list participant.
// Uses only the local container created by `npm run db:start`; no remote credentials.
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { randomUUID } from "node:crypto";

function sql(query, { marker, onMarker } = {}) {
  return new Promise((resolve, reject) => {
    const child = spawn("docker", ["exec", "-i", "supabase_db_astra", "psql",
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
