// AST-053: deliberate production release, gated against the exact green main twice.
import { execFileSync } from "node:child_process";
import { readFile, readdir } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { publicSupabaseConfig } from "../lib/supabase-config.ts";
import { packageVercelOutput } from "./vercel-output.mjs";
const root = fileURLToPath(new URL("../", import.meta.url));
const read = (command, args) => execFileSync(command, args, { cwd: root, encoding: "utf8", timeout: 30000 }).trim();
const run = (command, args) => execFileSync(command, args, { cwd: root, stdio: "inherit", timeout: 600000 });
if (process.argv.slice(2).some(arg => arg !== "--prepare")) throw new Error("Única opción: --prepare (compilar sin publicar).");
if ((await readdir(root)).some(name => /^\.env(?:\.|$)/.test(name) && name !== ".env.example")) throw new Error("Usa variables de proceso en un checkout limpio, sin archivos .env.");
const config = publicSupabaseConfig(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY);
if (config?.url !== "https://fwsbpmswvlgvqaccfisc.supabase.co") throw new Error("Falta la configuración pública del proyecto de entrega Astra.");
const project = JSON.parse(await readFile(new URL("../.vercel/project.json", import.meta.url), "utf8"));
if (project.projectName !== "astra-entrega" || !project.projectId || !project.orgId) throw new Error("Enlaza explícitamente el proyecto Vercel astra-entrega antes de publicar.");
run("npm", ["run", "release:check"]);
const sha = read("git", ["rev-parse", "HEAD"]);
run("npm", ["run", "build"]);
run("npm", ["run", "release:check"]);
if (read("git", ["rev-parse", "HEAD"]) !== sha) throw new Error("El checkout cambió durante la compilación.");
const remote = read("git", ["remote", "get-url", "origin"]);
const repo = /github\.com[/:]([\w.-]+\/[\w.-]+?)(?:\.git)?$/.exec(remote)?.[1];
const runs = JSON.parse(read("gh", ["run", "list", "--repo", repo, "--workflow", "CI", "--event", "push", "--branch", "main", "--commit", sha, "--limit", "1", "--json", "url", "--jq", "."]));
await packageVercelOutput(root, { commit: sha, ciUrl: runs[0].url, builtAt: new Date().toISOString(), supabaseProject: "fwsbpmswvlgvqaccfisc" });
console.log("Artefacto estático preparado para " + sha);
if (!process.argv.includes("--prepare")) {
  // Re-check immediately before publishing; the CLI uploads only .vercel/output.
  run("npm", ["run", "release:check"]);
  run("npm", ["exec", "--yes", "--package=vercel@69.0.0", "--", "vercel", "deploy", "--prebuilt", "--prod", "--yes"]);
}
