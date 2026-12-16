// Tamaño de póster según dónde se muestra, como Astra original: el catálogo guarda la
// variante w500 de TMDB, pero una miniatura de 56 px no necesita bajar 60-90 KB.
// TMDB: w185 (miniaturas), w342 (rejillas y tarjetas), w500 (ficha). AniList: medium/large.
export type PosterSize = "w185" | "w342" | "w500";
const TMDB = /^(https:\/\/image\.tmdb\.org\/t\/p\/)(?:w\d+|original)(\/)/;
const ANILIST = /^(https:\/\/s4\.anilist\.co\/file\/anilistcdn\/media\/anime\/cover\/)(?:small|medium|large|extraLarge)(\/)/;

export function posterSize(url: string, size: PosterSize): string;
export function posterSize(url: string | null | undefined, size: PosterSize): string | null;
export function posterSize(url: string | null | undefined, size: PosterSize) {
  if (!url) return null;
  if (TMDB.test(url)) return url.replace(TMDB, `$1${size}$2`);
  if (ANILIST.test(url)) return url.replace(ANILIST, `$1${size === "w185" ? "medium" : "large"}$2`);
  return url;
}
