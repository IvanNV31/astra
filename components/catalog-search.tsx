"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { CatalogSearchController } from "@/lib/catalog-search";
import { catalogTitleKey, type CatalogTitle } from "@/lib/catalog-client";
import { EmptyState, LoadingState, PosterFill } from "./ui";
import { SearchBar } from "./search-bar";
import { StarRow } from "./star-row";

const LABELS = { movie: "Película", series: "Serie", anime: "Anime" };
function RetrySources({ errors, busy, onRetry }: { errors: { label: string; message: string; retryAt: number }[]; busy: boolean; onRetry: () => void }) {
  const [clock, setClock] = useState(() => Date.now());
  const deadline = Math.min(...errors.map(error => error.retryAt));
  useEffect(() => {
    const timer = setInterval(() => { const now = Date.now(); setClock(now); if (now >= deadline) clearInterval(timer); }, 1000);
    return () => clearInterval(timer);
  }, [deadline]);
  const seconds = Math.max(0, Math.ceil((deadline - clock) / 1000));
  return <div className="catalog-errors"><div role="alert">{errors.map(error => <p key={error.label}><strong>{error.label}:</strong> {error.message}</p>)}</div>
    <button type="button" disabled={busy || seconds > 0} onClick={onRetry}>{seconds > 0 ? `Reintentar en ${seconds} s` : "Reintentar fuentes con error"}</button>
  </div>;
}
import { TitleDetail as CatalogInformation } from "./title-detail";
export { CatalogInformation };

const KIND_FILTERS = [["all", "Todas"], ["movie", "Películas"], ["series", "Series"], ["anime", "Animes"]] as const;

/** Barra de búsqueda de Descubrir: vive en la cabecera superior. */
export function CatalogSearchBar({ controller }: { controller: CatalogSearchController }) {
  const state = useSyncExternalStore(controller.subscribe, controller.getSnapshot, controller.getSnapshot);
  const history = [...new Set(state.history.map(entry => entry.query))];
  return <SearchBar inputId="catalog-query" value={state.query} maxLength={200} placeholder="Buscar películas y series…" label="Buscar en el catálogo"
    invalid={!!state.validation} describedBy="catalog-query-help" history={history} onClearHistory={() => controller.clearHistory()}
    onChange={query => controller.search(query, state.kind)} />;
}

export function CatalogSearch({ controller }: { controller: CatalogSearchController }) {
  const state = useSyncExternalStore(controller.subscribe, controller.getSnapshot, controller.getSnapshot);
  const [selected, setSelected] = useState<CatalogTitle | null>(null);
  const more = useRef<HTMLButtonElement>(null);
  const resultsHeading = useRef<HTMLHeadingElement>(null);
  const restoreMoreFocus = useRef(false);
  useEffect(() => {
    if (!state.loadingMore && restoreMoreFocus.current) {
      if (document.activeElement === document.body || document.activeElement === more.current) (more.current ?? resultsHeading.current)?.focus({ preventScroll: true });
      restoreMoreFocus.current = false;
    }
  }, [state.loadingMore, state.items]);
  const pending = state.status === "waiting" || state.status === "loading";
  return <section className="catalog-search" aria-label="Buscar en el catálogo">
    <div className="astra-screen-head">
      <div>
        <h1 className="astra-screen-title" tabIndex={-1}>Descubrir</h1>
        <p className="astra-screen-sub">Busca cualquier título y añádelo a tu lista o puntúalo al momento.</p>
      </div>
    </div>
    <p className="astra-search-help" id="catalog-query-help" role={state.validation ? "alert" : undefined}>
      {state.validation || "Escribe al menos 2 caracteres para buscar en el catálogo."}</p>
    <section className="astra-filter-chips astra-chip-section">
      <div>
        <div className="astra-filter-title">Tipo</div>
        <div className="astra-filter-chip-row" role="group" aria-label="Tipo de catálogo">
          {KIND_FILTERS.map(([kind, label]) => <button key={kind} type="button" aria-pressed={state.kind === kind}
            className="astra-pressable astra-filter-chip" onClick={() => controller.search(state.query, kind)}>{label}</button>)}
        </div>
      </div>
    </section>
    {state.status === "idle" && <EmptyState title="¿Qué te apetece ver?" text="Busca una historia por su nombre para empezar." />}
    {pending && <LoadingState label={state.status === "waiting" ? "Preparando búsqueda…" : "Buscando en el catálogo…"} cards={6} />}
    {!!state.errors.length && <RetrySources key={state.errors.map(error => error.retryAt).join(":")} errors={state.errors} busy={state.loadingMore} onRetry={() => controller.retry()} />}
    {state.status === "ready" && <div aria-busy={state.loadingMore}>
      {!!state.items.length && <>
        <h2 ref={resultsHeading} tabIndex={-1} className="sr-only">Resultados cargados ({state.items.length})</h2>
        <section className="astra-grid" aria-label="Resultados del catálogo">{state.items.map((item, index) => <div className="astra-card" key={catalogTitleKey(item)}>
          <div className="astra-card-poster" onClick={() => setSelected(item)}>
            <PosterFill url={item.posterUrl} title={item.name} eager={index < 2} />
            <span className="astra-card-type" data-type={item.mediaType}>{LABELS[item.mediaType]}</span>
          </div>
          <div className="astra-card-body">
            <button type="button" className="astra-card-title" aria-label={`Ver información de ${item.name}`} onClick={() => setSelected(item)}>{item.name}</button>
            <div className="astra-card-meta">{(item.year ?? "—") + " · " + LABELS[item.mediaType]}</div>
            <div className="astra-card-rating"><StarRow value={0} size={16} /><span>{item.provider === "tmdb" ? "TMDB" : "AniList"}</span></div>
          </div>
        </div>)}</section>
      </>}
      {!state.items.length && !state.errors.length && <EmptyState title="Sin resultados" text="Prueba con otro nombre o selecciona otro tipo de título." />}
      {state.loadingMore && <LoadingState label="Cargando más resultados…" />}
      {state.hasMore && <button ref={more} type="button" disabled={state.loadingMore} className="astra-pressable astra-load-more"
        onClick={() => { restoreMoreFocus.current = true; controller.loadMore(); }}>Cargar más resultados</button>}
    </div>}
    <p className="catalog-attribution">Datos de TMDB y AniList. Este producto utiliza la API de TMDB, pero no está avalado ni certificado por TMDB.</p>
    {selected && <CatalogInformation key={catalogTitleKey(selected)} item={selected} onClose={() => setSelected(null)} />}
  </section>;
}
