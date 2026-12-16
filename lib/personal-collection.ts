import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database, Tables } from "./database.types.ts";
import type { CatalogTitle } from "../supabase/functions/_shared/catalog-contract.ts";
import { IMMUTABLE, validateAvatar } from "./profile-editor.ts";
import { shrinkImage } from "./image-shrink.ts";
// Portada: hasta 1200 px de lado, suficiente para la cabecera en PC con pantalla retina.
const COVER_SIDE = 1200;

export type PersonalTitle = CatalogTitle & { id: string; ratingMode: string };
export type ListInvitation = { list_id: string; name: string; owner_username: string; role: "editor" | "viewer" };
export type ListMember = { list_id: string; user_id: string; username: string; role: "editor" | "viewer"; status: "invited" | "active" };
export type ListAccess = { invitations: ListInvitation[]; members: ListMember[] };
export type PersonalSnapshot = ListAccess & {
  status: "loading" | "ready" | "error"; busy: boolean; error: string; notice: string;
  titles: PersonalTitle[]; ratings: Tables<"ratings">[]; states: Tables<"collection_states">[];
  favorites: Tables<"favorites">[]; memberships: Tables<"list_members">[]; lists: Tables<"lists">[]; items: Tables<"list_items">[];
  episodes: EpisodeRating[];
};
export function personalAverage(ratings: { score: number }[]): number | null {
  return ratings.length ? ratings.reduce((sum, rating) => sum + rating.score, 0) / ratings.length : null;
}
export function personalScore(value: number | null): string {
  return value === null ? "Sin puntuar" : `${value.toLocaleString("es", { minimumFractionDigits: 1, maximumFractionDigits: 1 })} / 5`;
}
export function validPersonalScore(value: number): boolean { return Number.isFinite(value) && value >= 1 && value <= 5 && Number.isInteger(value * 2); }
const normalized = (value: string) => value.normalize("NFD").replace(/\p{M}/gu, "").toLocaleLowerCase("es").trim();
export function selectPersonalTitles(state: PersonalSnapshot, ids: Set<string>, query: string, kind: string, sort: string): PersonalTitle[] {
  const latest = (id: string) => [...state.ratings, ...(state.episodes ?? [])].filter(row => row.title_id === id).reduce((time, row) => Math.max(time, Date.parse(row.updated_at)), 0);
  const score = (id: string) => (state.episodes ? titleAverage(state, id) : personalAverage(state.ratings.filter(row => row.title_id === id))) ?? -1;
  return state.titles.filter(title => ids.has(title.id) && (kind === "all" || title.mediaType === kind) && normalized(title.name).includes(normalized(query)))
    .sort((a, b) => (sort === "rating" ? score(b.id) - score(a.id) : sort === "year" ? (b.year ?? -1) - (a.year ?? -1) : sort === "title" ? 0 : latest(b.id) - latest(a.id)) || a.name.localeCompare(b.name, "es") || a.id.localeCompare(b.id));
}
const empty = (): PersonalSnapshot => ({ status: "loading", busy: false, error: "", notice: "", titles: [], ratings: [], episodes: [], states: [], favorites: [], memberships: [], lists: [], items: [], invitations: [], members: [] });
export type EpisodeRating = { title_id: string; season_id: string; episode_number: number; score: number; updated_at: string };
/** Nota de una temporada: media exacta de sus episodios si los hay; si no, la nota de temporada. */
export function seasonAverage(state: Pick<PersonalSnapshot, "ratings" | "episodes">, titleId: string, seasonId: string): number | null {
  const episodes = state.episodes.filter(row => row.title_id === titleId && row.season_id === seasonId);
  if (episodes.length) return personalAverage(episodes);
  return state.ratings.find(row => row.title_id === titleId && row.season_id === seasonId)?.score ?? null;
}
/** Media del título con la precisión de los episodios (las filas de temporada guardan medias redondeadas). */
export function titleAverage(state: Pick<PersonalSnapshot, "ratings" | "episodes">, titleId: string): number | null {
  const rows = state.ratings.filter(row => row.title_id === titleId);
  return personalAverage(rows.map(row => ({ score: row.season_id ? seasonAverage(state, titleId, row.season_id) ?? row.score : row.score })));
}
/** La fila de temporada derivada de los episodios: media redondeada a medias estrellas. */
export const roundedSeasonScore = (episodes: { score: number }[]) => Math.min(5, Math.max(1, Math.round(personalAverage(episodes)! * 2) / 2));

const RECONCILE_MS = 1500;
// Como el original, que llega con la colección ya cargada desde el servidor: aquí se guarda la última
// colección confirmada de la cuenta en este dispositivo y se muestra al abrir mientras se actualiza.
// Solo filas que la propia cuenta puede leer; se borra al cerrar sesión o si caduca la sesión.
const CACHE_PREFIX = "astra-collection-cache-v1:";
const CACHE_FIELDS = ["titles", "ratings", "episodes", "states", "favorites", "memberships", "lists", "items", "invitations", "members"] as const;
const storage = () => { try { return typeof localStorage === "undefined" ? null : localStorage; } catch { return null; } };
export function forgetCollectionCache() {
  const store = storage(); if (!store) return;
  try {
    const keys = Array.from({ length: store.length }, (_, index) => store.key(index)).filter((key): key is string => !!key?.startsWith(CACHE_PREFIX));
    keys.forEach(key => store.removeItem(key));
  } catch { /* nada que borrar */ }
}
function readCache(userId: string): Partial<PersonalSnapshot> | null {
  try {
    const raw = storage()?.getItem(CACHE_PREFIX + userId);
    if (!raw) return null;
    const value = JSON.parse(raw) as Record<string, unknown>;
    if (value.userId !== userId || !CACHE_FIELDS.every(field => Array.isArray(value[field]))) return null;
    return Object.fromEntries(CACHE_FIELDS.map(field => [field, value[field]])) as Partial<PersonalSnapshot>;
  } catch { return null; }
}
const unref = (timer: ReturnType<typeof setTimeout>) => { (timer as unknown as { unref?: () => void }).unref?.(); return timer; };
export class PersonalCollectionController {
  sort = "recent";
  setSort(sort: string) {
    if (!["recent", "rating", "title", "year"].includes(sort)) return;
    this.sort = sort;
    try { sessionStorage.setItem(`astra-collection-sort:${this.userId}`, sort); } catch { /* Sorting still works in memory. */ }
  }
  private state = empty();
  private listeners = new Set<() => void>();
  /** Cambia al cerrar sesión: invalida escrituras y lecturas de la cuenta anterior. */
  private epoch = 0;
  /** Cambia en cada lectura: solo la más reciente publica resultados. */
  private generation = 0;
  private abort: AbortController | null = null;
  /** Escrituras optimistas aún sin confirmar; mientras haya alguna, una lectura no pisa la vista. */
  private pending = 0;
  private reconcileTimer: ReturnType<typeof setTimeout> | null = null;
  /** Cola por fila: dos cambios rápidos sobre la misma nota llegan al servidor en orden. */
  private queues = new Map<string, Promise<unknown>>();
  readonly userId: string;
  private client: SupabaseClient<Database>;
  constructor(userId: string, client: SupabaseClient<Database>) {
    this.userId = userId; this.client = client;
    try {
      const value = sessionStorage.getItem(`astra-collection-sort:${userId}`);
      if (value && ["recent", "rating", "title", "year"].includes(value)) this.sort = value;
    } catch { /* Storage is optional. */ }
    const cached = readCache(userId);
    if (cached) this.state = { ...this.state, ...cached, status: "ready" };
  }
  private cacheTimer: ReturnType<typeof setTimeout> | null = null;
  /** Guarda la vista confirmada sin bloquear: se agrupan los cambios seguidos. */
  private persist() {
    if (this.cacheTimer) return;
    this.cacheTimer = unref(setTimeout(() => {
      this.cacheTimer = null;
      if (this.state.status !== "ready" || this.pending) return;
      const value: Record<string, unknown> = { userId: this.userId };
      for (const field of CACHE_FIELDS) value[field] = this.state[field];
      try { storage()?.setItem(CACHE_PREFIX + this.userId, JSON.stringify(value)); } catch { /* sin espacio: la próxima apertura carga de la red */ }
    }, 400));
  }
  getSnapshot = () => this.state;
  /** Los avisos de éxito son temporales: la interfaz los retira tras unos segundos o al cerrarlos. */
  dismissNotice(notice?: string) { if (this.state.notice && (notice === undefined || this.state.notice === notice)) this.emit({ notice: "" }); }
  subscribe = (listener: () => void) => { this.listeners.add(listener); return () => this.listeners.delete(listener); };
  private emit(value: Partial<PersonalSnapshot>) {
    this.state = { ...this.state, ...value }; this.listeners.forEach(listener => listener());
    if (CACHE_FIELDS.some(field => field in value)) this.persist();
  }
  dispose() {
    this.epoch++; this.generation++; this.abort?.abort(); this.state = empty(); this.pending = 0; this.queues.clear();
    if (this.cacheTimer) clearTimeout(this.cacheTimer); this.cacheTimer = null;
    if (this.reconcileTimer) clearTimeout(this.reconcileTimer);
    try { sessionStorage.removeItem(`astra-collection-sort:${this.userId}`); } catch { /* Optional UI preference only. */ }
  }
  async refreshIfReady() {
    if (this.state.status === "ready" && !this.state.busy && !this.pending) await this.refresh();
  }
  /** Registra los datos públicos de un título abierto para que aparezca al instante en la colección. */
  remember(title: PersonalTitle) {
    if (this.state.titles.some(row => row.id === title.id)) return;
    this.state = { ...this.state, titles: [...this.state.titles, title] };
  }
  private scheduleReconcile() {
    if (this.reconcileTimer) clearTimeout(this.reconcileTimer);
    this.reconcileTimer = unref(setTimeout(() => { this.reconcileTimer = null; if (this.state.status !== "ready") return; if (!this.pending) void this.refresh(); else this.scheduleReconcile(); }, RECONCILE_MS));
  }
  async refresh(preserveFailure = false): Promise<boolean> {
    if (this.pending) { this.scheduleReconcile(); return true; }
    const failure = preserveFailure ? this.state.error : "";
    const generation = ++this.generation, epoch = this.epoch;
    this.abort?.abort(); const abort = this.abort = new AbortController();
    const current = () => generation === this.generation && epoch === this.epoch && !abort.signal.aborted;
    // Explicit stable pagination avoids PostgREST's default row limit silently truncating a collection.
    const all = async <T>(read: (from: number) => PromiseLike<{ data: T[] | null; error: unknown }>): Promise<T[]> => {
      const rows: T[] = [];
      for (let from = 0; ; from += 500) {
        const result = await read(from);
        if (result.error || !result.data || !current()) throw new Error("read_failed");
        rows.push(...result.data); if (result.data.length < 500) return rows;
      }
    };
    try {
      const session = await this.client.auth.getSession();
      if (!current()) return false;
      if (session.error || session.data.session?.user.id !== this.userId) throw new Error("account_changed");
      const bearer = `Bearer ${session.data.session.access_token}`;
      const [ratings, episodes, states, favorites, lists, memberships, access, visibleItems] = await Promise.all([
        all<Tables<"ratings">>(from => this.client.from("ratings").select("*").eq("user_id", this.userId).order("id").range(from, from + 499).setHeader("Authorization", bearer).abortSignal(abort.signal)),
        all<EpisodeRating>(from => this.client.from("episode_ratings").select("title_id,season_id,episode_number,score,updated_at").eq("user_id", this.userId).order("title_id").order("season_id").order("episode_number").range(from, from + 499).setHeader("Authorization", bearer).abortSignal(abort.signal)),
        all<Tables<"collection_states">>(from => this.client.from("collection_states").select("*").eq("user_id", this.userId).order("title_id").range(from, from + 499).setHeader("Authorization", bearer).abortSignal(abort.signal)),
        all<Tables<"favorites">>(from => this.client.from("favorites").select("*").eq("user_id", this.userId).order("title_id").range(from, from + 499).setHeader("Authorization", bearer).abortSignal(abort.signal)),
        all<Tables<"lists">>(from => this.client.from("lists").select("*").order("id").range(from, from + 499).setHeader("Authorization", bearer).abortSignal(abort.signal)),
        all<Tables<"list_members">>(from => this.client.from("list_members").select("*").eq("user_id", this.userId).eq("status", "active").order("list_id").range(from, from + 499).setHeader("Authorization", bearer).abortSignal(abort.signal)),
        this.client.rpc("get_list_access").setHeader("Authorization", bearer).abortSignal(abort.signal),
        // RLS ya limita los elementos a las listas visibles: se piden a la vez que las listas, sin esperarlas.
        all<Tables<"list_items">>(from => this.client.from("list_items").select("*").order("list_id").order("title_id").range(from, from + 499).setHeader("Authorization", bearer).abortSignal(abort.signal)),
      ]);
      if (access.error || !access.data) throw new Error("read_failed");
      const listAccess = access.data as unknown as ListAccess;
      const memberIds = new Set(memberships.map(row => row.list_id));
      const accessibleLists = lists.filter(list => list.owner_id === this.userId || memberIds.has(list.id));
      const accessibleIds = new Set(accessibleLists.map(list => list.id));
      const items = visibleItems.filter(item => accessibleIds.has(item.list_id));
      // Los títulos ya conocidos no se vuelven a pedir: solo los nuevos.
      const known = new Map(this.state.titles.map(title => [title.id, title]));
      const ids = [...new Set([...ratings, ...states, ...favorites, ...items].map(row => row.title_id))];
      const missing = ids.filter(id => !known.has(id));
      const titles: PersonalTitle[] = ids.flatMap(id => known.get(id) ?? []);
      // Los títulos nuevos se piden en paralelo y solo con las columnas que usa la app.
      const batches = await Promise.all(Array.from({ length: Math.ceil(missing.length / 100) }, (_, index) =>
        this.client.from("titles").select("id,metadata,rating_mode").in("id", missing.slice(index * 100, index * 100 + 100)).setHeader("Authorization", bearer).abortSignal(abort.signal)));
      for (const result of batches) {
        if (result.error || !result.data) throw new Error("read_failed");
        for (const row of result.data) {
          const metadata = row.metadata as unknown as CatalogTitle;
          if (metadata && typeof metadata.name === "string" && Array.isArray(metadata.genres)) titles.push({ ...metadata, id: row.id, ratingMode: row.rating_mode });
        }
      }
      if (!current()) return false;
      // Un cambio optimista empezó durante la lectura: se publica después, al confirmarse.
      if (this.pending) { this.scheduleReconcile(); return true; }
      this.emit({ status: failure ? "error" : "ready", error: failure, ratings, episodes, states, favorites, lists: accessibleLists, memberships, items, titles, ...listAccess }); return true;
    } catch {
      if (current()) this.emit({ status: "error", error: "No pudimos actualizar tu colección. Reintenta para ver su estado guardado." });
      return false;
    }
  }
  /** Escrituras de formularios (listas, invitaciones): bloquean mientras se guardan y releen al terminar. */
  private async mutate(operation: (token: string) => PromiseLike<{ error: unknown }>, notice: string) {
    if (this.state.busy || this.state.status !== "ready") return false;
    this.emit({ busy: true, error: "", notice: "" });
    const epoch = this.epoch;
    try {
      await Promise.all([...this.queues.values()]);
      if (epoch !== this.epoch || this.state.status !== "ready") return false;
      // Pin this write to the originating account, even if the shared Auth client switches
      // sessions while an async request is being dispatched. Never persist or log this token.
      const session = await this.client.auth.getSession();
      if (epoch !== this.epoch) return false;
      if (session.error || session.data.session?.user.id !== this.userId) throw new Error("account_changed");
      const result = await operation(session.data.session.access_token);
      if (epoch !== this.epoch) return false;
      if (result.error) throw result.error;
      if (!await this.refresh()) return false;
      this.emit({ notice });
      return true;
    } catch (error) { if (epoch === this.epoch) this.emit({ status: "error", error: mutationMessage(error) }); return false; }
    finally { if (this.state.busy) this.emit({ busy: false }); }
  }
  /**
   * Escrituras rápidas (notas, favoritas, Por ver, listas desde la ficha): se ven al instante,
   * se envían en orden por fila y se reconcilian con el servidor en segundo plano.
   */
  private optimistic(key: string, patch: (state: PersonalSnapshot) => Partial<PersonalSnapshot>, operation: (token: string) => PromiseLike<{ error: unknown }>, notice: string) {
    if (this.state.status !== "ready" || this.state.busy) return Promise.resolve(false);
    const epoch = this.epoch;
    ++this.generation; this.abort?.abort();
    if (this.reconcileTimer) { clearTimeout(this.reconcileTimer); this.reconcileTimer = null; }
    this.pending++;
    this.emit({ ...patch(this.state), error: "", notice: "" });
    const run = async () => {
      if (epoch !== this.epoch) return false;
      let failed = false, saved = false;
      try {
        if (this.state.status !== "ready") throw new Error("previous_write_failed");
        const session = await this.client.auth.getSession();
        if (epoch !== this.epoch) return false;
        if (session.error || session.data.session?.user.id !== this.userId) throw new Error("account_changed");
        const result = await operation(session.data.session.access_token);
        if (epoch !== this.epoch) return false;
        if (result.error) throw result.error;
        saved = true;
        return true;
      } catch (error) {
        failed = true;
        if (epoch === this.epoch) this.emit({ status: "error", error: this.state.error || mutationMessage(error), notice: "" });
        return false;
      } finally {
        if (epoch === this.epoch) {
          this.pending = Math.max(0, this.pending - 1);
          if (saved && !this.pending && this.state.status === "ready") this.emit({ notice });
          // Un fallo deshace la vista optimista releyendo el estado guardado.
          if (!this.pending && (failed || this.state.status === "error")) await this.refresh(true);
          else if (this.state.status === "ready") this.scheduleReconcile();
        }
      }
    };
    const next = (this.queues.get(key) ?? Promise.resolve()).then(run, run);
    this.queues.set(key, next);
    void next.finally(() => { if (this.queues.get(key) === next) this.queues.delete(key); });
    return next;
  }
  rate(titleId: string, seasonId: string | null, score: number | null) {
    if (score !== null && !validPersonalScore(score)) { this.emit({ error: "Elige una nota de 1 a 5 en pasos de 0,5." }); return Promise.resolve(false); }
    const now = new Date().toISOString();
    return this.optimistic(`rate:${titleId}:${seasonId}`, state => {
      const old = state.ratings.find(row => row.title_id === titleId && row.season_id === seasonId);
      const ratings = state.ratings.filter(row => row !== old);
      if (score !== null) ratings.push({ id: old?.id ?? `local:${titleId}:${seasonId}`, user_id: this.userId, title_id: titleId, season_id: seasonId, score, created_at: old?.created_at ?? now, updated_at: now });
      return { ratings, states: score === null ? state.states : state.states.map(row => row.title_id === titleId ? { ...row, in_watchlist: false } : row) };
    }, token => this.client.rpc("set_personal_rating", { p_title: titleId, ...(seasonId === null ? {} : { p_season: seasonId }), ...(score === null ? {} : { p_score: score }) }).setHeader("Authorization", `Bearer ${token}`), score === null ? "Nota quitada" : "Nota guardada");
  }
  /** Nota de un episodio. La temporada pasa a ser la media de sus episodios puntuados. */
  rateEpisode(titleId: string, seasonId: string, episode: number, score: number | null) {
    if (score !== null && !validPersonalScore(score)) { this.emit({ error: "Elige una nota de 1 a 5 en pasos de 0,5." }); return Promise.resolve(false); }
    if (!Number.isInteger(episode) || episode < 1 || episode > 10000) return Promise.resolve(false);
    const now = new Date().toISOString();
    return this.optimistic(`episode:${titleId}:${seasonId}`, state => {
      const episodes = state.episodes.filter(row => !(row.title_id === titleId && row.season_id === seasonId && row.episode_number === episode));
      if (score !== null) episodes.push({ title_id: titleId, season_id: seasonId, episode_number: episode, score, updated_at: now });
      const season = episodes.filter(row => row.title_id === titleId && row.season_id === seasonId);
      const old = state.ratings.find(row => row.title_id === titleId && row.season_id === seasonId);
      const ratings = state.ratings.filter(row => row !== old);
      if (season.length) ratings.push({ id: old?.id ?? `local:${titleId}:${seasonId}`, user_id: this.userId, title_id: titleId, season_id: seasonId, score: roundedSeasonScore(season), created_at: old?.created_at ?? now, updated_at: now });
      return { episodes, ratings, states: season.length ? state.states.map(row => row.title_id === titleId ? { ...row, in_watchlist: false } : row) : state.states };
    }, token => this.client.rpc("set_episode_rating", { p_title: titleId, p_season: seasonId, p_episode: episode, ...(score === null ? {} : { p_score: score }) }).setHeader("Authorization", `Bearer ${token}`), score === null ? "Nota quitada" : "Nota guardada");
  }
  favorite(titleId: string) {
    const exists = this.state.favorites.some(row => row.title_id === titleId);
    return this.optimistic(`favorite:${titleId}`, state => ({ favorites: exists ? state.favorites.filter(row => row.title_id !== titleId)
      : [...state.favorites, { user_id: this.userId, title_id: titleId, created_at: new Date().toISOString() }] }),
    token => (exists ? this.client.from("favorites").delete().eq("user_id", this.userId).eq("title_id", titleId)
      : this.client.from("favorites").upsert({ user_id: this.userId, title_id: titleId }, { onConflict: "user_id,title_id", ignoreDuplicates: true })).setHeader("Authorization", `Bearer ${token}`), exists ? "Quitada de Favoritas" : "Añadida a Favoritas");
  }
  collection(titleId: string, field: "in_watchlist" | "is_following", desired?: boolean) {
    const row = this.state.states.find(value => value.title_id === titleId);
    const value = desired ?? !row?.[field];
    const change = field === "in_watchlist" ? { in_watchlist: value } : { is_following: value };
    const now = new Date().toISOString();
    return this.optimistic(`state:${titleId}`, state => ({ states: state.states.some(entry => entry.title_id === titleId)
      ? state.states.map(entry => entry.title_id === titleId ? { ...entry, ...change, updated_at: now } : entry)
      : [...state.states, { user_id: this.userId, title_id: titleId, in_watchlist: false, is_following: false, ...change, created_at: now, updated_at: now }] }),
    async token => {
      const headers = `Bearer ${token}`;
      const inserted = await this.client.from("collection_states")
        .upsert({ user_id: this.userId, title_id: titleId, ...change }, { onConflict: "user_id,title_id", ignoreDuplicates: true })
        .setHeader("Authorization", headers).select("title_id");
      if (inserted.error || inserted.data?.length) return inserted;
      return this.client.from("collection_states").update(change)
        .eq("user_id", this.userId).eq("title_id", titleId).setHeader("Authorization", headers);
    }, "Colección actualizada");
  }
  listItem(titleId: string, listId: string, selected = !this.state.items.some(row => row.title_id === titleId && row.list_id === listId)) {
    return this.optimistic(`item:${listId}:${titleId}`, state => ({ items: selected
      ? state.items.some(row => row.list_id === listId && row.title_id === titleId) ? state.items : [...state.items, { list_id: listId, title_id: titleId, position: 0, created_at: new Date().toISOString() }]
      : state.items.filter(row => !(row.list_id === listId && row.title_id === titleId)) }),
    token => this.client.rpc("set_list_item", { p_list: listId, p_title: titleId, p_selected: selected })
      .setHeader("Authorization", `Bearer ${token}`), "Lista actualizada");
  }
  async createList(name: string, description: string, titles: string[] = []) {
    const values = listValues(name, description);
    if (!values) return null;
    const id = crypto.randomUUID();
    const saved = await this.mutate(token => this.client.rpc("create_personal_list", {
      p_id: id, p_name: values.name, p_description: values.description, p_titles: titles,
    }).setHeader("Authorization", `Bearer ${token}`), "Lista creada");
    return saved ? id : null;
  }
  invite(listId: string, username: string, role: "viewer" | "editor") {
    return this.mutate(token => this.client.rpc("invite_to_list", { p_list: listId, p_username: username, p_role: role })
      .setHeader("Authorization", `Bearer ${token}`), "Invitación enviada. Si ya participa, conserva su acceso.");
  }
  membership(listId: string, userId: string, action: "accept" | "remove" | "viewer" | "editor") {
    return this.mutate(async token => {
      const query = action === "remove" ? this.client.from("list_members").delete()
        : this.client.from("list_members").update(action === "accept" ? { status: "active" } : { role: action });
      const result = await query.eq("list_id", listId).eq("user_id", userId)
        .setHeader("Authorization", `Bearer ${token}`).select("user_id").maybeSingle();
      return { error: result.error ?? (result.data ? null : new Error("membership_unavailable")) };
    }, action === "accept" ? "Invitación aceptada" : action === "remove" ? "Acceso retirado" : "Permiso actualizado");
  }
  editList(id: string, name: string, description: string) {
    const values = listValues(name, description);
    if (!values || !this.state.lists.some(list => list.id === id && list.owner_id === this.userId)) return Promise.resolve(false);
    return this.mutate(async token => {
      const result = await this.client.from("lists").update(values).eq("id", id).eq("owner_id", this.userId)
        .setHeader("Authorization", `Bearer ${token}`).select("id").maybeSingle();
      return { error: result.error ?? (result.data ? null : new Error("list_unavailable")) };
    }, "Lista actualizada");
  }
  /** Portada como en Astra original: foto en el bucket privado de la lista; null la quita. */
  async setListCover(id: string, cover: File | null) {
    const list = this.state.lists.find(row => row.id === id && row.owner_id === this.userId);
    if (!list) return false;
    if (cover) {
      const invalid = await validateAvatar(cover, "La portada debe pesar como máximo 2 MiB.");
      if (invalid) { this.emit({ error: invalid }); return false; }
      cover = await shrinkImage(cover, COVER_SIDE);
    }
    const previous = list.cover_path ?? null;
    const bucket = this.client.storage.from("list-covers");
    let upload: string | null = null;
    const saved = await this.mutate(async token => {
      if (cover) {
        upload = `${id}/${crypto.randomUUID()}.${cover.type === "image/png" ? "png" : cover.type === "image/jpeg" ? "jpg" : "webp"}`;
        const stored = await bucket.upload(upload, cover, { contentType: cover.type, upsert: false, cacheControl: IMMUTABLE });
        if (stored.error) return { error: new Error("cover_upload_failed") };
      }
      const result = await this.client.from("lists").update({ cover_path: upload }).eq("id", id).eq("owner_id", this.userId)
        .setHeader("Authorization", `Bearer ${token}`).select("id").maybeSingle();
      const error = result.error ?? (result.data ? null : new Error("list_unavailable"));
      if (error && upload) await bucket.remove([upload]);
      return { error };
    }, cover ? "Portada actualizada" : "Portada quitada");
    // Las rutas son inmutables: la foto anterior ya no la usa nadie.
    if (saved && previous && previous !== upload) void bucket.remove([previous]);
    return saved;
  }
}


export function listValues(name: string, description: string) {
  const values = { name: name.trim(), description: description.trim() };
  if (!values.name || Array.from(values.name).length > 50 || Array.from(values.description).length > 160) return null;
  return values;
}

function mutationMessage(error: unknown): string {
  const message = error && typeof error === "object" && "message" in error ? String(error.message) : "";
  const specific: Record<string, string> = {
    recipient_unavailable: "No puedes invitar a ese @usuario. Comprueba que exista y que sea otra cuenta.",
    list_forbidden: "Ya no tienes permiso para modificar esta lista.",
    cover_upload_failed: "No pudimos subir la portada. Tu lista sigue igual; inténtalo de nuevo.",
    invalid_cover: "No pudimos subir la portada. Tu lista sigue igual; inténtalo de nuevo.",
    "List allows at most five active participants including owner": "La lista ya tiene 5 participantes activos. Pide al propietario que libere un lugar antes de aceptar.",
  };
  return Object.hasOwn(specific, message) ? specific[message] : "No pudimos confirmar el cambio. Reintenta para ver su estado guardado.";
}
