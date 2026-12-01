import { CATALOG, INITIAL_LISTS, type Title, type UserList, type MediaKind } from "./demo-data.ts";

export interface Preferences { name: string; username: string; theme: "light" | "dark"; reducedMotion: boolean }
export interface DemoState { version: 1; titles: Title[]; lists: UserList[]; preferences: Preferences }
export const STORAGE_KEY = "astra-wireframe-v1";
export const DEFAULT_PREFERENCES: Preferences = { name: "Iván", username: "ivan", theme: "light", reducedMotion: false };

export function initialState(): DemoState {
  return { version: 1, titles: CATALOG.map(t => ({ ...t, seasonRatings: [...t.seasonRatings] })),
    lists: INITIAL_LISTS.map(l => ({ ...l, titleIds: [...l.titleIds] })), preferences: { ...DEFAULT_PREFERENCES } };
}

export type Action =
  | { type: "rate"; id: string; rating: number; season?: number }
  | { type: "favorite"; id: string }
  | { type: "watchlist"; id: string }
  | { type: "create-list"; id: string; name: string; description: string }
  | { type: "list-title"; listId: string; titleId: string }
  | { type: "preferences"; value: Partial<Preferences> }
  | { type: "reset" }
  | { type: "restore"; value: DemoState };

const validRating = (value: unknown): value is number => typeof value === "number" && Number.isFinite(value) && (value === 0 || value >= 1) && value <= 5 && Number.isInteger(value * 2);
export const average = (values: number[]) => {
  const scored = values.filter(v => v > 0);
  return scored.length ? Math.round(scored.reduce((sum, v) => sum + v, 0) / scored.length * 10) / 10 : 0;
};

export function reducer(state: DemoState, action: Action): DemoState {
  if (action.type === "restore") return action.value;
  if (action.type === "reset") return initialState();
  if (action.type === "preferences") return { ...state, preferences: { ...state.preferences, ...action.value } };
  if (action.type === "create-list") {
    const name = action.name.trim();
    if (!name || name.length > 50 || state.lists.some(l => l.id === action.id || normalize(l.name) === normalize(name))) return state;
    return { ...state, lists: [...state.lists, { id: action.id, name, description: action.description.trim().slice(0, 160), titleIds: [], shared: false }] };
  }
  if (action.type === "list-title") {
    if (!state.titles.some(t => t.id === action.titleId)) return state;
    return { ...state, lists: state.lists.map(l => l.id !== action.listId ? l : { ...l,
      titleIds: l.titleIds.includes(action.titleId) ? l.titleIds.filter(id => id !== action.titleId) : [...l.titleIds, action.titleId] }) };
  }
  if (action.type === "rate" && !validRating(action.rating)) return state;
  return { ...state, titles: state.titles.map(title => {
    if (title.id !== action.id) return title;
    if (action.type === "favorite") return { ...title, favorite: !title.favorite };
    if (action.type === "watchlist") return { ...title, watchlist: !title.watchlist };
    if (action.type === "rate") {
      let seasons = title.seasonRatings;
      if (action.season !== undefined) {
        if (!Number.isInteger(action.season) || action.season < 0 || action.season >= seasons.length) return title;
        seasons = seasons.map((score, i) => i === action.season ? action.rating : score);
      }
      const rating = action.season !== undefined ? average(seasons) : action.rating;
      return { ...title, rating, seasonRatings: seasons, watchlist: rating === 0, watching: rating > 0 ? false : title.watching };
    }
    return title;
  }) };
}

export function normalize(value: string) { return value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim(); }
export function filterTitles(titles: Title[], query: string, kind: MediaKind | "todos") {
  return titles.filter(t => (kind === "todos" || t.kind === kind) && normalize(t.name).includes(normalize(query)));
}

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
export function restoreState(raw: string | null): DemoState {
  const state = initialState();
  if (!raw) return state;
  try {
    const data: unknown = JSON.parse(raw);
    if (!isRecord(data) || data.version !== 1) return state;
    if (isRecord(data.preferences)) {
      const p = data.preferences;
      state.preferences = {
        name: typeof p.name === "string" && p.name.trim() ? p.name.trim().slice(0, 40) : DEFAULT_PREFERENCES.name,
        username: typeof p.username === "string" && /^[a-z0-9_]{3,20}$/.test(p.username) ? p.username : DEFAULT_PREFERENCES.username,
        theme: p.theme === "dark" ? "dark" : "light", reducedMotion: p.reducedMotion === true,
      };
    }
    if (Array.isArray(data.titles)) {
      const savedTitles = data.titles.filter(isRecord);
      state.titles = state.titles.map(title => {
        const saved = savedTitles.find(t => t.id === title.id);
        if (!saved) return title;
        const seasons = Array.isArray(saved.seasonRatings) && saved.seasonRatings.length === title.seasonRatings.length && saved.seasonRatings.every(validRating) ? saved.seasonRatings : title.seasonRatings;
        return { ...title, rating: seasons.length ? average(seasons) : validRating(saved.rating) ? saved.rating : title.rating,
          favorite: typeof saved.favorite === "boolean" ? saved.favorite : title.favorite,
          watchlist: typeof saved.watchlist === "boolean" ? saved.watchlist : title.watchlist,
          watching: typeof saved.watching === "boolean" ? saved.watching : title.watching, seasonRatings: seasons };
      });
    }
    if (Array.isArray(data.lists)) {
      const seen = new Set<string>();
      state.lists = data.lists.filter(isRecord).filter(l => {
        if (typeof l.id !== "string" || !l.id || seen.has(l.id) || typeof l.name !== "string" || !l.name.trim()) return false;
        seen.add(l.id); return true;
      }).map(l => ({ id: l.id as string, name: (l.name as string).trim().slice(0, 50),
        description: typeof l.description === "string" ? l.description.slice(0, 160) : "", shared: l.shared === true,
        titleIds: Array.isArray(l.titleIds) ? [...new Set(l.titleIds.filter((id): id is string => typeof id === "string" && state.titles.some(t => t.id === id)))] : [] }));
    }
    return state;
  } catch { return state; }
}
