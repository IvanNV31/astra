import type { CatalogRequest, CatalogResponse, CatalogScheduleEvent, CatalogTitle } from "./catalog-client.ts";

// AST-044: agenda de estrenos de los títulos que sigue una cuenta. Las fechas vienen del
// proxy de catálogo (TMDB/AniList con caché); este módulo solo decide qué día local mostrar.
export type ScheduledTitle = Pick<CatalogTitle, "provider" | "mediaType" | "externalId" | "name"> & { id: string };
export type ScheduleState = { status: "loading" } | { status: "ready"; events: CatalogScheduleEvent[] } | { status: "error"; message: string };
export interface AgendaEntry<T extends ScheduledTitle = ScheduledTitle> { key: string; title: T; event: CatalogScheduleEvent; day: string; time: string | null }

export const scheduleKey = (title: Pick<CatalogTitle, "provider" | "mediaType" | "externalId">) => `${title.provider}:${title.mediaType}:${title.externalId}`;

/** Día y hora locales de un evento. Las fechas sin hora (TMDB) no se desplazan por zona horaria. */
export function localSlot(event: CatalogScheduleEvent, timeZone?: string): { day: string; time: string | null } {
  if (!event.airingAt) return { day: event.date, time: null };
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" })
    .formatToParts(new Date(event.airingAt));
  const part = (type: string) => parts.find(value => value.type === type)?.value ?? "";
  return { day: `${part("year")}-${part("month")}-${part("day")}`, time: `${part("hour")}:${part("minute")}` };
}

export function buildAgenda<T extends ScheduledTitle>(titles: T[], schedules: ReadonlyMap<string, ScheduleState>, timeZone?: string) {
  const byDay = new Map<string, AgendaEntry<T>[]>();
  const undated: T[] = [];
  const failed: T[] = [];
  let pending = 0;
  for (const title of titles) {
    const schedule = schedules.get(scheduleKey(title));
    if (!schedule || schedule.status === "loading") { pending++; continue; }
    if (schedule.status === "error") { failed.push(title); continue; }
    if (!schedule.events.length) { undated.push(title); continue; }
    for (const event of schedule.events) {
      const { day, time } = localSlot(event, timeZone);
      const entry = { key: `${title.id}:${event.kind}:${event.season ?? ""}:${event.episode ?? ""}:${event.airingAt ?? event.date}`, title, event, day, time };
      byDay.set(day, [...(byDay.get(day) ?? []), entry]);
    }
  }
  for (const entries of byDay.values()) entries.sort((a, b) => (a.time ?? "").localeCompare(b.time ?? "") || a.title.name.localeCompare(b.title.name, "es") || (a.event.episode ?? 0) - (b.event.episode ?? 0));
  const byName = (a: T, b: T) => a.name.localeCompare(b.name, "es");
  return { byDay, days: [...byDay.keys()].sort(), undated: undated.sort(byName), failed: failed.sort(byName), pending };
}

type Translate = (source: string, vars?: Record<string, string | number>) => string;
const spanish: Translate = (source, vars) => vars ? source.replace(/\{(\w+)\}/g, (match, key: string) => key in vars ? String(vars[key]) : match) : source;
export function eventLabel(event: CatalogScheduleEvent, mediaType: CatalogTitle["mediaType"], t: Translate = spanish): string {
  if (event.kind === "release") return t(mediaType === "movie" ? "Estreno" : "Estreno de la serie");
  if (event.season !== null && event.episode !== null) return event.episode === 1 ? t("Estreno T{season}", { season: event.season }) : t("T{season} · E{episode}", { season: event.season, episode: event.episode });
  return event.episode !== null ? (event.episode === 1 ? t("Estreno · Ep. 1") : t("Episodio {episode}", { episode: event.episode })) : t("Episodio");
}

type Requester = (request: CatalogRequest, signal: AbortSignal) => Promise<CatalogResponse>;
/**
 * Carga horarios con concurrencia limitada. Cada instancia pertenece a una cuenta (se crea
 * dentro del proveedor de colección personal) y solo guarda datos públicos del proveedor.
 */
export class ReleaseScheduleLoader {
  private states = new Map<string, ScheduleState>();
  private listeners = new Set<() => void>();
  private abort = new AbortController();
  private queue: ScheduledTitle[] = [];
  private running = 0;
  private request: Requester;
  private concurrency: number;
  private language: () => CatalogRequest["language"];
  constructor(request: Requester, concurrency = 3, language: () => CatalogRequest["language"] = () => "es-ES") { this.request = request; this.concurrency = concurrency; this.language = language; }
  getSnapshot = () => this.states;
  subscribe = (listener: () => void) => { this.listeners.add(listener); return () => { this.listeners.delete(listener); }; };
  private set(key: string, state: ScheduleState) { this.states = new Map(this.states).set(key, state); this.listeners.forEach(listener => listener()); }
  /** Pide los títulos que aún no tienen horario; no repite cargas ni errores salvo `retry`. */
  ensure(titles: ScheduledTitle[]) {
    for (const title of titles) {
      const key = scheduleKey(title);
      if (this.states.has(key) || this.queue.some(item => scheduleKey(item) === key)) continue;
      this.set(key, { status: "loading" });
      this.queue.push(title);
    }
    this.pump();
  }
  retry(titles: ScheduledTitle[]) {
    const keys = new Set(titles.map(scheduleKey));
    this.states = new Map([...this.states].filter(([key, state]) => !(keys.has(key) && state.status === "error")));
    this.ensure(titles);
  }
  dispose() { this.abort.abort(); this.queue = []; this.listeners.clear(); }
  private pump() {
    while (this.running < this.concurrency && this.queue.length && !this.abort.signal.aborted) {
      const title = this.queue.shift()!;
      this.running++;
      void this.load(title).finally(() => { this.running--; this.pump(); });
    }
  }
  private async load(title: ScheduledTitle) {
    const key = scheduleKey(title);
    try {
      const response = await this.request({ action: "schedule", provider: title.provider, mediaType: title.mediaType, language: this.language(), id: title.externalId }, this.abort.signal);
      if (this.abort.signal.aborted) return;
      if (response.data.action !== "schedule") throw new Error("unexpected");
      this.set(key, { status: "ready", events: response.data.events });
    } catch (error) {
      if (this.abort.signal.aborted) return;
      this.set(key, { status: "error", message: error instanceof Error && error.message ? error.message : "No pudimos consultar las fechas." });
    }
  }
}
