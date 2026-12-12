// AST-027: read-only guard to run before deploying main (#53).
import { execFileSync } from "node:child_process";
import { releaseBlocker } from "../lib/release-gate.ts";
const read = (command, args) => execFileSync(command, args, { encoding: "utf8", timeout: 30000 }).trim();
if (read("git", ["status", "--porcelain", "--untracked-files=all"])) throw new Error("Entrega bloqueada: hay cambios sin confirmar en el checkout.");
const sha = read("git", ["rev-parse", "HEAD"]);
const remote = read("git", ["remote", "get-url", "origin"]);
const match = /github\.com[/:]([A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+?)(?:\.git)?$/.exec(remote);
if (!match) throw new Error("No se pudo identificar el repositorio GitHub.");
const repo = match[1];
const main = read("git", ["ls-remote", "origin", "refs/heads/main"]).split(/\s+/)[0];
if (main !== sha) throw new Error("Entrega bloqueada: HEAD no es el main remoto actual.");
const runs = JSON.parse(read("gh", ["run", "list", "--repo", repo, "--workflow", "CI", "--event", "push", "--branch", "main",
  "--commit", sha, "--limit", "1", "--json", "databaseId,headSha,status,conclusion,url", "--jq", "."]));
const run = runs[0];
const jobs = run ? JSON.parse(read("gh", ["run", "view", String(run.databaseId), "--repo", repo, "--json", "jobs", "--jq", "."])).jobs : [];
const blocker = releaseBlocker(sha, run, jobs);
if (blocker) throw new Error("Entrega bloqueada: " + blocker);
console.log("CI de entrega correcto para " + sha + "\n" + run.url);
