import { CatalogRequestError, catalogTitleKey, type CatalogRequest, type CatalogResponse, type CatalogTitle } from "./catalog-client.ts";
export type CatalogKind = "all" | "movie" | "series" | "anime";
const SOURCES = [
  { provider: "tmdb", mediaType: "movie", label: "Películas" },
  { provider: "tmdb", mediaType: "series", label: "Series" },
  { provider: "anilist", mediaType: "anime", label: "Animes" },
] as const;
type Source = typeof SOURCES[number];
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
    const validation = length > 100 || /[\p{Cc}\p{Cf}]/u.test(query) ? "Usa entre 2 y 100 caracteres, sin caracteres de control." : "";
    this.publish({ query, kind, items: [], errors: [], hasMore: false, loadingMore: false, validation, status: length < 2 || validation ? "idle" : "waiting" });
    if (length < 2 || validation) return;
    const epoch = this.epoch;
    this.timer = setTimeout(() => {
      if (epoch !== this.epoch) return;
      this.partitions = SOURCES.filter(source => kind === "all" || source.mediaType === kind).map(source => ({ source, page: 0, hasNext: true, items: [], error: null, retryAt: 0 }));
      const history = [{ query: normalized, kind }, ...this.state.history.filter(item => item.query.toLocaleLowerCase("es") !== normalized.toLocaleLowerCase("es") || item.kind !== kind)].slice(0, 6);
      this.publish({ status: "loading", history });
      void this.load(this.partitions, normalized, epoch);
    }, this.debounceMs);
  }
  private async load(targets: Partition[], query: string, epoch: number) {
    this.abort = new AbortController();
    const signal = this.abort.signal;
    await Promise.all(targets.map(async partition => {
      try {
        const result = await this.transport({ action: "search", provider: partition.source.provider, mediaType: partition.source.mediaType, query, page: partition.page + 1, language: "es-ES" }, signal);
        if (epoch !== this.epoch || signal.aborted) return;
        if (result.data.action !== "search" || result.data.page !== partition.page + 1) throw new CatalogRequestError();
        partition.items.push(...result.data.items); partition.page = result.data.page; partition.hasNext = result.data.hasNextPage && partition.page < 500;
        partition.error = null; partition.retryAt = 0;
      } catch (error) {
        if (epoch !== this.epoch || signal.aborted) return;
        partition.error = error instanceof CatalogRequestError ? error : new CatalogRequestError();
        partition.retryAt = Date.now() + partition.error.retryAfter * 1000;
      }
    }));
    if (epoch !== this.epoch || signal.aborted) return;
    const items = [...new Map(this.partitions.flatMap(partition => partition.items).map(item => [catalogTitleKey(item), item])).values()];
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
  clearHistory() { this.publish({ history: [] }); }
}
