import test from "node:test";
import assert from "node:assert/strict";
import { releaseBlocker, REQUIRED_RELEASE_JOBS } from "./release-gate.ts";
const sha = "a".repeat(40);
const run = { headSha: sha, status: "completed", conclusion: "success", url: "https://github.com/example/actions/runs/1" };
const jobs = REQUIRED_RELEASE_JOBS.map(name => ({ name, status: "completed", conclusion: "success" }));
test("release blocks absent, stale, running and failed CI even if another revision passed", () => {
  assert.ok(releaseBlocker(sha, undefined, jobs));
  assert.ok(releaseBlocker("b".repeat(40), run, jobs));
  assert.ok(releaseBlocker(sha, { ...run, status: "in_progress", conclusion: "" }, jobs));
  assert.ok(releaseBlocker(sha, { ...run, conclusion: "failure" }, jobs));
});
test("release blocks missing, skipped and cancelled principal flow jobs", () => {
  assert.ok(releaseBlocker(sha, run, jobs.filter(job => job.name !== "database")));
  for (const conclusion of ["skipped", "cancelled", "failure"]) {
    assert.ok(releaseBlocker(sha, run, jobs.map(job => job.name === "database" ? { ...job, conclusion } : job)));
  }
});
test("release permits only complete green checks on the exact commit", () => {
  assert.equal(releaseBlocker(sha, run, jobs), null);
});
