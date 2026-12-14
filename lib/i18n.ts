import { EN } from "./i18n-en.ts";
import type { Lang } from "./device-preferences.ts";

// Astra se escribe en español; el inglés es una traducción completa indexada por el texto
// de origen. `{nombre}` interpola valores. Un texto sin traducción se muestra en español.
export type Vars = Record<string, string | number>;
const interpolate = (text: string, vars?: Vars) => vars ? text.replace(/\{(\w+)\}/g, (match, key: string) => key in vars ? String(vars[key]) : match) : text;
export function translate(lang: Lang, source: string, vars?: Vars): string {
  return interpolate(lang === "en" ? EN[source] ?? source : source, vars);
}
export const hasTranslation = (source: string) => Object.hasOwn(EN, source);

/** Géneros de AniList (solo en inglés) para mostrarlos en español. */
const ANILIST_GENRES_ES: Record<string, string> = {
  Action: "Acción", Adventure: "Aventura", Comedy: "Comedia", Drama: "Drama", Ecchi: "Ecchi", Fantasy: "Fantasía", Horror: "Terror",
  "Mahou Shoujo": "Chicas mágicas", Mecha: "Mecha", Music: "Música", Mystery: "Misterio", Psychological: "Psicológico", Romance: "Romance",
  "Sci-Fi": "Ciencia ficción", "Slice of Life": "Recuentos de la vida", Sports: "Deportes", Supernatural: "Sobrenatural", Thriller: "Suspense",
};
/** Géneros en el idioma elegido: AniList los da en inglés y TMDB en el idioma de la consulta guardada. */
export function genreLabel(lang: Lang, genre: string) { return lang === "es" ? ANILIST_GENRES_ES[genre] ?? genre : EN[genre] ?? genre; }
