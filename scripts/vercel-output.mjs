// AST-053: package only the static export, never the source checkout or environment files.
import { cp, mkdir, readFile, readdir, rm, writeFile } from "node:fs/promises";
import path from "node:path";
export async function packageVercelOutput(root, release) {
  const source = path.join(root, "out"), output = path.join(root, ".vercel/output");
  for (const name of ["index.html", "404.html", "sw.js", "manifest.webmanifest"]) await readFile(path.join(source, name));
  async function rejectPrivateFiles(dir) {
    for (const entry of await readdir(dir, { withFileTypes: true })) {
      if (entry.name.startsWith(".") || /\.(?:pem|key|map)$/i.test(entry.name)) throw new Error("Archivo no publicable en la exportación: " + entry.name);
      if (entry.isDirectory()) await rejectPrivateFiles(path.join(dir, entry.name));
    }
  }
  await rejectPrivateFiles(source);
  await rm(output, { recursive: true, force: true });
  await mkdir(output, { recursive: true });
  await cp(source, path.join(output, "static"), { recursive: true });
  await writeFile(path.join(output, "static/release.json"), JSON.stringify(release, null, 2) + "\n");
  const config = { version: 3, routes: [
    { src: "/.*", headers: { "X-Content-Type-Options": "nosniff", "Referrer-Policy": "strict-origin-when-cross-origin" }, continue: true },
    { src: "/sw\\.js", headers: { "Cache-Control": "no-store", "Service-Worker-Allowed": "/", "Content-Type": "application/javascript; charset=utf-8" }, continue: true },
    { src: "/manifest\\.webmanifest", headers: { "Content-Type": "application/manifest+json", "Cache-Control": "no-cache" }, continue: true },
    { src: "/release\\.json", headers: { "Cache-Control": "no-store" }, continue: true },
    { src: "/(?:index\\.html)?", headers: { "Cache-Control": "no-cache" }, continue: true },
    { src: "/", dest: "/index.html" },
    { handle: "filesystem" },
    { src: "/.*", dest: "/404.html", status: 404 }
  ] };
  await writeFile(path.join(output, "config.json"), JSON.stringify(config, null, 2) + "\n");
  return output;
}
