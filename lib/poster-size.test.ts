import test from "node:test";
import assert from "node:assert/strict";
import { posterSize } from "./poster-size.ts";

test("pide a TMDB el tamaño de póster que se va a mostrar", () => {
  assert.equal(posterSize("https://image.tmdb.org/t/p/w500/abc.jpg", "w185"), "https://image.tmdb.org/t/p/w185/abc.jpg");
  assert.equal(posterSize("https://image.tmdb.org/t/p/original/abc.jpg", "w342"), "https://image.tmdb.org/t/p/w342/abc.jpg");
});

test("usa la portada mediana de AniList en miniaturas", () => {
  const large = "https://s4.anilist.co/file/anilistcdn/media/anime/cover/large/bx1.jpg";
  assert.equal(posterSize(large, "w185"), "https://s4.anilist.co/file/anilistcdn/media/anime/cover/medium/bx1.jpg");
  assert.equal(posterSize(large, "w342"), large);
});

test("deja intactas las URL ajenas y los vacíos", () => {
  assert.equal(posterSize("blob:http://x/1", "w185"), "blob:http://x/1");
  assert.equal(posterSize(null, "w185"), null);
});
