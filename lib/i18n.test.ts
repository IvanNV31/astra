import test from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { genreLabel, hasTranslation, translate } from "./i18n.ts";
import { DEFAULT_DEVICE_PREFERENCES, parseDevicePreferences } from "./device-preferences.ts";

test("every literal passed to t() in the interface has an English translation", () => {
  const missing: string[] = [];
  for (const file of readdirSync("components").filter(name => name.endsWith(".tsx"))) {
    const source = readFileSync(`components/${file}`, "utf8");
    const literals = [...source.matchAll(/\bt\(\s*"((?:[^"\\]|\\.)*)"/g), ...source.matchAll(/\bt\([^()"]*?\?\s*"((?:[^"\\]|\\.)*)"\s*:\s*"((?:[^"\\]|\\.)*)"/g)]
      .flatMap(match => match.slice(1).filter(Boolean));
    for (const literal of literals) if (!hasTranslation(literal)) missing.push(`${file}: ${literal}`);
  }
  assert.deepEqual(missing, []);
});

test("translation interpolates values in both languages and falls back to Spanish", () => {
  assert.equal(translate("es", "{count} títulos", { count: 3 }), "3 títulos");
  assert.equal(translate("en", "{count} títulos", { count: 3 }), "3 titles");
  assert.equal(translate("en", "Texto sin traducir"), "Texto sin traducir");
  assert.equal(translate("en", "T{season} · E{episode}", { season: 2, episode: 5 }), "S2 · E5");
  assert.equal(genreLabel("es", "Slice of Life"), "Recuentos de la vida");
  assert.equal(genreLabel("en", "Comedia"), "Comedy");
});

test("device preferences ignore unknown values", () => {
  assert.deepEqual(parseDevicePreferences("{oops"), DEFAULT_DEVICE_PREFERENCES);
  assert.deepEqual(parseDevicePreferences(JSON.stringify({ language: "fr", colorTheme: "vega", textScale: "xl", highContrast: "yes", showTabLabels: true })),
    { ...DEFAULT_DEVICE_PREFERENCES, colorTheme: "vega", textScale: "xl", showTabLabels: true });
});
