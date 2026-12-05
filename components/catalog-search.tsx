"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import Image from "next/image";
import { ArrowRight, Image as ImageIcon, Search, X } from "lucide-react";
import { CatalogSearchController, type CatalogKind } from "@/lib/catalog-search";
import { CatalogRequestError, catalogTitleKey, requestCatalog, type CatalogTitle } from "@/lib/catalog-client";
import { getSupabaseClient } from "@/lib/supabase-client";
import { EmptyState, LoadingState, Modal } from "./ui";

const LABELS = { movie: "Película", series: "Serie", anime: "Anime" };
export function CatalogPoster({ item }: { item: CatalogTitle }) {
  const [failed, setFailed] = useState(false);
  return <span className="catalog-poster">{item.posterUrl && !failed
    ? <Image src={item.posterUrl} alt={`Póster de ${item.name}`} width={200} height={300} unoptimized onError={() => setFailed(true)} />
    : <span className="catalog-poster-fallback"><ImageIcon size={28} aria-hidden="true" /><span>Sin imagen</span></span>}</span>;
}
function RetrySources({ errors, busy, onRetry }: { errors: { label: string; message: string; retryAt: number }[]; busy: boolean; onRetry: () => void }) {
  const [clock, setClock] = useState(() => Date.now());
  const deadline = Math.min(...errors.map(error => error.retryAt));
  useEffect(() => {
    const timer = setInterval(() => { const now = Date.now(); setClock(now); if (now >= deadline) clearInterval(timer); }, 1000);
    return () => clearInterval(timer);
  }, [deadline]);
  const seconds = Math.max(0, Math.ceil((deadline - clock) / 1000));
  return <div className="catalog-errors"><div role="alert">{errors.map(error => <p key={error.label}><strong>{error.label}:</strong> {error.message}</p>)}</div>
    <button className="button" disabled={busy || seconds > 0} onClick={onRetry}>{seconds > 0 ? `Reintentar en ${seconds} s` : "Reintentar fuentes con error"}</button>
  </div>;
}
export function CatalogInformation({ item, onClose }: { item: CatalogTitle; onClose: () => void }) {
  const [detail, setDetail] = useState<CatalogTitle | null>(null);
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    const abort = new AbortController();
    const client = getSupabaseClient();
    if (client) void requestCatalog(client, { action: "detail", provider: item.provider, mediaType: item.mediaType, id: item.externalId, language: "es-ES" }, abort.signal)
      .then(result => { if (!abort.signal.aborted && result.data.action === "detail") setDetail(result.data.item); })
      .catch(error => { if (!abort.signal.aborted) setError(error instanceof CatalogRequestError ? error.message : "No pudimos abrir este título. Inténtalo de nuevo."); });
    return () => abort.abort();
  }, [item.provider, item.mediaType, item.externalId, attempt]);
  return <Modal title="Información del título" onClose={onClose} wide>
    {error ? <div className="catalog-errors"><p role="alert">{error}</p><button className="button" onClick={() => { setError(""); setAttempt(value => value + 1); }}>Reintentar título</button></div>
      : !detail ? <LoadingState label="Cargando información del título…" /> : <>
        <div className="catalog-detail-heading"><CatalogPoster item={detail} /><div><span className="mini-label">{LABELS[detail.mediaType]}{detail.year ? ` · ${detail.year}` : ""}</span><h3>{detail.name}</h3>
          <p>{detail.genres.join(" · ")}</p>{detail.runtimeMinutes !== null && <p>{detail.runtimeMinutes} min</p>}
          {detail.providerScore !== null && <p>Nota en {detail.provider === "tmdb" ? "TMDB" : "AniList"}: {detail.providerScore.toLocaleString("es", { maximumFractionDigits: 1 })} / 10</p>}</div></div>
        <p className="catalog-overview">{detail.overview || "Este título aún no tiene una sinopsis disponible."}</p>
        <a className="text-button" href={detail.sourceUrl} target="_blank" rel="noreferrer">Ver en {detail.provider === "tmdb" ? "TMDB" : "AniList"} <ArrowRight size={16} /></a>
      </>}
  </Modal>;
}
export function CatalogSearch({ controller }: { controller: CatalogSearchController }) {
  const state = useSyncExternalStore(controller.subscribe, controller.getSnapshot, controller.getSnapshot);
  const [selected, setSelected] = useState<CatalogTitle | null>(null);
  const input = useRef<HTMLInputElement>(null);
  const more = useRef<HTMLButtonElement>(null);
  const resultsHeading = useRef<HTMLHeadingElement>(null);
  const restoreMoreFocus = useRef(false);
  useEffect(() => {
    if (!state.loadingMore && restoreMoreFocus.current) {
      if (document.activeElement === document.body || document.activeElement === more.current) (more.current ?? resultsHeading.current ?? input.current)?.focus({ preventScroll: true });
      restoreMoreFocus.current = false;
    }
  }, [state.loadingMore, state.items]);
  const pending = state.status === "waiting" || state.status === "loading";
  const change = (query: string, kind: CatalogKind = state.kind) => controller.search(query, kind);
  return <section className="catalog-search" aria-label="Buscar en el catálogo">
    <header className="page-heading"><div><span className="eyebrow">ENCUENTRA TU PRÓXIMA HISTORIA</span><h1 tabIndex={-1}>Descubrir</h1><p>Busca películas, series y anime en el catálogo.</p></div></header>
    <label className="sr-only" htmlFor="catalog-query">Buscar en el catálogo</label>
    <div className="search-field"><Search size={18} aria-hidden="true" /><input id="catalog-query" ref={input} type="search" autoComplete="off" placeholder="Buscar películas, series o anime…" value={state.query} maxLength={200}
      aria-describedby="catalog-query-help" aria-invalid={!!state.validation} onChange={event => change(event.target.value)} />
      {state.query && <button className="icon-button" aria-label="Limpiar búsqueda de catálogo" onClick={() => { change(""); input.current?.focus(); }}><X size={16} /></button>}</div>
    <p className="form-hint" id="catalog-query-help">{state.validation || "Escribe al menos 2 caracteres. Esta búsqueda consulta el catálogo; tu colección tiene su propio buscador."}</p>
    <div className="filters" role="group" aria-label="Tipo de catálogo">{([['all', 'Todas'], ['movie', 'Películas'], ['series', 'Series'], ['anime', 'Animes']] as const).map(([kind, label]) =>
      <button key={kind} aria-pressed={state.kind === kind} className={state.kind === kind ? "active" : ""} onClick={() => change(state.query, kind)}>{label}</button>)}
      {state.kind !== "all" && <button onClick={() => change(state.query, "all")}>Restablecer tipo</button>}</div>
    {state.status === "idle" && <>{!!state.history.length && <section className="catalog-history" aria-label="Búsquedas recientes"><div className="section-heading"><h2>Búsquedas recientes</h2><button className="text-button" onClick={() => controller.clearHistory()}>Borrar historial</button></div>
      <div>{state.history.map(entry => <button className="button" key={`${entry.kind}:${entry.query}`} onClick={() => { change(entry.query, entry.kind); input.current?.focus(); }}>{entry.query}</button>)}</div></section>}
      <EmptyState title="¿Qué te apetece ver?" text="Busca una historia por su nombre para empezar." /></>}
    {pending && <LoadingState label={state.status === "waiting" ? "Preparando búsqueda…" : "Buscando en el catálogo…"} cards={6} />}
    {!!state.errors.length && <RetrySources key={state.errors.map(error => error.retryAt).join(":")} errors={state.errors} busy={state.loadingMore} onRetry={() => controller.retry()} />}
    {state.status === "ready" && <div aria-busy={state.loadingMore}>
      {!!state.items.length && <><h2 ref={resultsHeading} tabIndex={-1} className="catalog-result-heading">Resultados cargados ({state.items.length})</h2><div className="title-grid">{state.items.map(item => <article className="catalog-card" key={catalogTitleKey(item)}>
        <button className="catalog-open" aria-label={`Ver información de ${item.name}`} onClick={() => setSelected(item)}><CatalogPoster item={item} /><strong>{item.name}</strong></button>
        <span className="card-meta">{item.year ?? "Año no disponible"} · {LABELS[item.mediaType]}</span><span className="catalog-source">{item.provider === "tmdb" ? "TMDB" : "AniList"}</span>
      </article>)}</div></>}
      {!state.items.length && !state.errors.length && <EmptyState title="Sin resultados" text="Prueba con otro nombre o selecciona otro tipo de título." />}
      {state.loadingMore && <LoadingState label="Cargando más resultados…" />}
      {state.hasMore && <button ref={more} disabled={state.loadingMore} className="button catalog-more" onClick={() => { restoreMoreFocus.current = true; controller.loadMore(); }}>Cargar más resultados</button>}
    </div>}
    <p className="catalog-attribution">Datos de TMDB y AniList. Este producto utiliza la API de TMDB, pero no está avalado ni certificado por TMDB.</p>
    {selected && <CatalogInformation key={catalogTitleKey(selected)} item={selected} onClose={() => setSelected(null)} />}
  </section>;
}
