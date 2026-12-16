import { CatalogRequestError, catalogTitleKey, type CatalogRequest, type CatalogResponse, type CatalogTitle } from "./catalog-client.ts";
export type CatalogKind = "all" | "movie" | "series" | "anime";
const SOURCES = [
  { provider: "tmdb", mediaType: "movie", label: "Películas" },
  { provider: "tmdb", mediaType: "series", label: "Series" },
  { provider: "tmdb", mediaType: "anime", label: "Animes" },
] as const;
// Anime: primero TMDB (una ficha con temporadas y episodios, como Astra original). Si TMDB
// no encuentra el anime buscado, la búsqueda continúa en AniList para no perderlo.
const ANIME_FALLBACK = { provider: "anilist", mediaType: "anime", label: "Animes" } as const;
type Source = typeof SOURCES[number] | typeof ANIME_FALLBACK;
interface Partition { source: Source; page: number; hasNext: boolean; items: CatalogTitle[]; error: CatalogRequestError | null; retryAt: number }
export interface CatalogSearchState {
  query: string; kind: CatalogKind; status: "idle" | "waiting" | "loading" | "ready"; items: CatalogTitle[];
  loadingMore: boolean; hasMore: boolean; errors: { label: string; message: string; retryAt: number }[];
  history: { query: string; kind: CatalogKind }[]; validation: string;
}
const initial = (): CatalogSearchState => ({ query: "", kind: "all", status: "idle", items: [], loadingMore: false, hasMore: false, errors: [], history: [], validation: "" });
export class CatalogSearchController {
  private state = initial();
  private listeners = new Set<() => void>();
  private transport: (request: CatalogRequest, signal: AbortSignal) => Promise<CatalogResponse>;
  private debounceMs: number;
  private partitions: Partition[] = [];
  private timer: ReturnType<typeof setTimeout> | undefined;
  private abort: AbortController | undefined;
  private epoch = 0;
  constructor(transport: (request: CatalogRequest, signal: AbortSignal) => Promise<CatalogResponse>, debounceMs = 400) { this.transport = transport; this.debounceMs = debounceMs; }
  getSnapshot = () => this.state;
  subscribe = (listener: () => void) => { this.listeners.add(listener); return () => { this.listeners.delete(listener); }; };
  private publish(value: Partial<CatalogSearchState>) { this.state = { ...this.state, ...value }; this.listeners.forEach(listener => listener()); }
  cancel() { this.epoch++; clearTimeout(this.timer); this.abort?.abort(); }
  dispose() { this.cancel(); this.partitions = []; this.state = initial(); this.listeners.clear(); }
  search(query: string, kind: CatalogKind = this.state.kind) {
    this.cancel();
    const normalized = query.normalize("NFC").trim().replace(/\s+/gu, " ");
    const length = Array.from(normalized).length;
    this.partitions = [];
    const isSearch = length > 0;
    const validation = length > 100 || /[\p{Cc}\p{Cf}]/u.test(query) ? "Usa entre 2 y 100 caracteres, sin caracteres de control." : "";
    this.publish({ query, kind, items: [], errors: [], hasMore: false, loadingMore: false, validation, status: validation || (isSearch && length < 2) ? "idle" : isSearch ? "waiting" : "loading" });
    if (validation || (isSearch && length < 2)) return;
    const epoch = this.epoch;
    const start = () => {
      if (epoch !== this.epoch) return;
      this.partitions = SOURCES.filter(source => kind === "all" || source.mediaType === kind).map(source => ({ source, page: 0, hasNext: true, items: [], error: null, retryAt: 0 }));
      const history = isSearch ? [{ query: normalized, kind }, ...this.state.history.filter(item => item.query.toLocaleLowerCase("es") !== normalized.toLocaleLowerCase("es") || item.kind !== kind)].slice(0, 6) : this.state.history;
      this.publish({ status: "loading", history });
      void this.load(this.partitions, normalized, epoch);
    };
    if (isSearch) this.timer = setTimeout(start, this.debounceMs);
    else start();
  }
  private async load(targets: Partition[], query: string, epoch: number) {
    this.abort = new AbortController();
    const signal = this.abort.signal;
    await Promise.all(targets.map(async partition => {
      try {
        const params = { provider: partition.source.provider, mediaType: partition.source.mediaType, page: partition.page + 1, language: "es-ES" } as const;
        const request: CatalogRequest = query ? { ...params, action: "search", query } : { ...params, action: "discover" };
        let result = await this.transport(request, signal);
        if (epoch !== this.epoch || signal.aborted) return;
        if (query && partition.page === 0 && partition.source.provider === "tmdb" && partition.source.mediaType === "anime"
          && result.data.action === "search" && result.data.items.length === 0) {
          partition.source = ANIME_FALLBACK;
          result = await this.transport({ ...request, provider: "anilist" }, signal);
          if (epoch !== this.epoch || signal.aborted) return;
        }
        if (result.data.action === "detail" || result.data.action !== request.action || result.data.page !== partition.page + 1) throw new CatalogRequestError();
        partition.items.push(...result.data.items); partition.page = result.data.page; partition.hasNext = result.data.hasNextPage && partition.page < 500;
        partition.error = null; partition.retryAt = 0;
      } catch (error) {
        if (epoch !== this.epoch || signal.aborted) return;
        partition.error = error instanceof CatalogRequestError ? error : new CatalogRequestError();
        partition.retryAt = Date.now() + partition.error.retryAfter * 1000;
      }
    }));
    if (epoch !== this.epoch || signal.aborted) return;
    const items = mergeCatalogPages(this.partitions.flatMap(partition => partition.items));
    this.publish({ items, status: "ready", loadingMore: false, hasMore: this.partitions.some(partition => partition.hasNext && !partition.error),
      errors: this.partitions.filter(partition => partition.error).map(partition => ({ label: partition.source.label, message: partition.error!.message, retryAt: partition.retryAt })) });
  }
  loadMore() {
    if (this.state.status !== "ready" || this.state.loadingMore) return;
    const targets = this.partitions.filter(partition => partition.hasNext && !partition.error);
    if (!targets.length) return;
    this.publish({ loadingMore: true });
    void this.load(targets, this.state.query.normalize("NFC").trim().replace(/\s+/gu, " "), this.epoch);
  }
  retry() {
    if (this.state.status !== "ready" || this.state.loadingMore) return;
    const targets = this.partitions.filter(partition => partition.error && partition.retryAt <= Date.now());
    if (!targets.length) return;
    this.publish({ loadingMore: true });
    void this.load(targets, this.state.query.normalize("NFC").trim().replace(/\s+/gu, " "), this.epoch);
  }
  browseIfIdle() {
    if (!this.state.query && this.state.status === "idle") this.search("", this.state.kind);
  }
  clearHistory() { this.publish({ history: [] }); }
}


function matchKeys(title: CatalogTitle, format: "movie" | "series") {
  if (!title.year) return [];
  return [title.name, title.originalName, ...(title.aliases ?? [])].flatMap(value => {
    const name = value?.normalize("NFKD").replace(/\p{M}/gu, "").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "");
    return name ? [`${format}:${title.year}:${name}`] : [];
  });
}

export function mergeCatalogPages(titles: CatalogTitle[]) {
  const unique = [...new Map(titles.map(item => [catalogTitleKey(item), item])).values()];
  const animeKeys = new Set(unique.flatMap(item => {
    if (item.provider !== "anilist") return [];
    if (item.format === "MOVIE") return matchKeys(item, "movie");
    if (["TV", "TV_SHORT", "ONA", "OVA", "SPECIAL"].includes(item.format ?? "")) return matchKeys(item, "series");
    return [];
  }));
  return unique.filter(item => item.provider !== "tmdb" || !item.animated || item.mediaType === "anime"
    || !matchKeys(item, item.mediaType).some(key => animeKeys.has(key)));
}
