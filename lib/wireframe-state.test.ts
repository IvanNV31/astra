import { test } from "node:test";
import assert from "node:assert/strict";
import { average, filterTitles, initialState, reducer, restoreState } from "./wireframe-state.ts";

test("puntuar una película la incorpora a Puntuadas y la quita de Por ver", () => {
  const before = initialState();
  const after = reducer(before, { type: "rate", id: "dune", rating: 4.5 });
  assert.equal(after.titles.find(t => t.id === "dune")?.rating, 4.5);
  assert.equal(after.titles.find(t => t.id === "dune")?.watchlist, false);
  assert.equal(before.titles.find(t => t.id === "dune")?.rating, 0);
});
test("el promedio excluye temporadas sin puntuar y se conserva al recargar", () => {
  let state = initialState();
  state = reducer(state, { type: "rate", id: "frieren", season: 1, rating: 4 });
  assert.equal(state.titles.find(t => t.id === "frieren")?.rating, 4.3);
  assert.equal(restoreState(JSON.stringify(state)).titles.find(t => t.id === "frieren")?.rating, 4.3);
  assert.equal(average([0, 4.5, 0]), 4.5);
});
test("ignora puntuaciones inválidas y temporadas inexistentes", () => {
  const state = initialState();
  for (const rating of [NaN, Infinity, -1, 0.5, 5.5, 3.2]) assert.deepEqual(reducer(state, { type: "rate", id: "dune", rating }), state);
  assert.deepEqual(reducer(state, { type: "rate", id: "frieren", rating: 4, season: 99 }), state);
});
test("una lista no admite duplicados y quitar un título conserva el catálogo", () => {
  const before = initialState();
  const after = reducer(before, { type: "list-title", listId: "sundays", titleId: "arrival" });
  const removed = reducer(after, { type: "list-title", listId: "sundays", titleId: "arrival" });
  assert.deepEqual(removed, before);
  assert.equal(after.titles.length, before.titles.length);
  assert.equal(reducer(before, { type: "create-list", id: "new", name: "  Para un domingo  ", description: "" }), before);
});
test("búsqueda sin tildes combinada con tipo y estado", () => {
  const state = initialState();
  assert.equal(filterTitles(state.titles, "chihiro", "anime")[0].id, "spirited");
  assert.equal(filterTitles(state.titles, "LA LLEGÁDA", "pelicula")[0].id, "arrival");
  assert.equal(filterTitles(state.titles.filter(t => t.rating > 0), "Dune", "todos").length, 0);
});
test("recupera preferencias y títulos sin aceptar metadatos desconocidos", () => {
  const state = initialState();
  state.preferences.theme = "dark";
  state.preferences.name = "Ana";
  const data = JSON.parse(JSON.stringify(state));
  data.titles[0].name = "Metadato alterado";
  data.titles.push({ id: "unknown", rating: 5 });
  data.lists[0].titleIds.push("unknown", "past-lives");
  const restored = restoreState(JSON.stringify(data));
  assert.equal(restored.preferences.theme, "dark");
  assert.equal(restored.preferences.name, "Ana");
  assert.equal(restored.titles[0].name, "Interstellar");
  assert.equal(restored.titles.length, state.titles.length);
  assert.equal(restored.lists[0].titleIds.filter(id => id === "past-lives").length, 1);
  assert.ok(!restored.lists[0].titleIds.includes("unknown"));
});
test("datos rotos o una versión incompatible recuperan la demo", () => {
  assert.deepEqual(restoreState("{"), initialState());
  assert.deepEqual(restoreState('{"version":2}'), initialState());
  assert.deepEqual(restoreState("null"), initialState());
});
test("reiniciar no conserva favoritos, listas ni preferencias modificadas", () => {
  let state = reducer(initialState(), { type: "favorite", id: "dune" });
  state = reducer(state, { type: "create-list", id: "new", name: "Nuevas", description: "" });
  state = reducer(state, { type: "preferences", value: { name: "Ana", theme: "dark" } });
  assert.deepEqual(reducer(state, { type: "reset" }), initialState());
});
