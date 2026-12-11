import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, mkdir, writeFile, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { packageVercelOutput } from "./vercel-output.mjs";
async function fixture(fn) {
  const root = await mkdtemp(path.join(tmpdir(), "astra-output-"));
  try {
    await mkdir(path.join(root, "out"));
    for (const name of ["index.html", "404.html", "sw.js", "manifest.webmanifest"]) await writeFile(path.join(root, "out", name), "public");
    await fn(root);
  } finally { await rm(root, { recursive: true, force: true }); }
}
test("static release exposes its revision and keeps worker/manifest headers before filesystem routing", () => fixture(async root => {
  await writeFile(path.join(root, ".env"), "PRIVATE_SENTINEL");
  const release = { commit: "a".repeat(40), ciUrl: "https://github.com/example/actions/runs/1" };
  const output = await packageVercelOutput(root, release);
  assert.deepEqual(JSON.parse(await readFile(path.join(output, "static/release.json"), "utf8")), release);
  await assert.rejects(readFile(path.join(output, "static/.env")));
  const config = JSON.parse(await readFile(path.join(output, "config.json"), "utf8"));
  assert.equal(config.version, 3);
  const worker = config.routes.find(route => route.src && new RegExp("^" + route.src + "$").test("/sw.js") && route.headers?.["Service-Worker-Allowed"]);
  assert.equal(worker.headers["Cache-Control"], "no-store");
  assert.equal(worker.continue, true);
  assert.ok(config.routes.indexOf(worker) < config.routes.findIndex(route => route.handle === "filesystem"));
  assert.equal(config.routes.at(-1).status, 404);
}));
test("refuses incomplete exports and files that could expose private material", () => fixture(async root => {
  await writeFile(path.join(root, "out/.env"), "PRIVATE_SENTINEL");
  await assert.rejects(packageVercelOutput(root, {}), /no publicable/);
  await rm(path.join(root, "out/.env"));
  await rm(path.join(root, "out/sw.js"));
  await assert.rejects(packageVercelOutput(root, {}), /ENOENT/);
}));
