import { spawnSync } from "node:child_process";
import { writeFileSync } from "node:fs";
import ts from "typescript";

const result = spawnSync("supabase", ["gen", "types", "--local", "--lang", "typescript", "--schema", "public"],
  { encoding: "utf8", timeout: 60000 });
if (result.error) throw result.error;
if (result.status !== 0) throw new Error(result.stderr || "Could not generate local database types");
const source = ts.createSourceFile("database.types.ts", result.stdout, ts.ScriptTarget.Latest, true, ts.ScriptKind.TS);
if (source.parseDiagnostics.length) throw new Error("Supabase returned invalid TypeScript");
const formatted = ts.createPrinter({ newLine: ts.NewLineKind.LineFeed }).printFile(source);
writeFileSync("lib/database.types.ts", `// Generated from local migrations with npm run db:types. Do not edit by hand.\n${formatted}`);
console.log("Updated lib/database.types.ts from the local database");
