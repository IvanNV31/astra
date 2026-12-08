"use client";

import { useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { CatalogSearchController } from "@/lib/catalog-search";
import { CatalogRequestError, catalogTitleKey, requestCatalog, type CatalogTitle } from "@/lib/catalog-client";
import { personalAverage } from "@/lib/personal-collection";
import { getSupabaseClient } from "@/lib/supabase-client";
import { EmptyState, LoadingState, PosterFill } from "./ui";
import { SearchBar } from "./search-bar";
import { PersonalFeedback, usePersonalCollection } from "./personal-collection";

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

/** Barra de búsqueda de Descubrir: vive en la cabecera superior (o dentro del selector de títulos). */
export function CatalogSearchBar({ controller }: { controller: CatalogSearchController }) {
  const state = useSyncExternalStore(controller.subscribe, controller.getSnapshot, controller.getSnapshot);
  const history = [...new Set(state.history.map(entry => entry.query))];
  return <SearchBar inputId="catalog-query" value={state.query} maxLength={200} placeholder="Buscar películas y series…" label="Buscar en el catálogo"
    clearLabel="Limpiar búsqueda de catálogo" invalid={!!state.validation} describedBy="catalog-query-help" history={history}
    onClearHistory={() => controller.clearHistory()} onChange={query => controller.search(query, state.kind)} />;
}

const BOOKMARK = "M6.5 4.5A2.5 2.5 0 0 1 9 2h6a2.5 2.5 0 0 1 2.5 2.5V21L12 17.7 6.5 21z";
const providerName = (item: CatalogTitle) => item.provider === "tmdb" ? "TMDB" : "AniList";

function CatalogCard({ item, index, children, open }: { item: CatalogTitle; index: number; children?: ReactNode; open: { label: string; pressed?: boolean; disabled?: boolean; onClick(): void } }) {
  return <div className="astra-card" data-selected={open.pressed || undefined}>
    <div className="astra-card-poster" onClick={open.disabled ? undefined : open.onClick}>
      <PosterFill url={item.posterUrl} title={item.name} eager={index < 2} />
      <span className="astra-card-type" data-type={item.mediaType}>{LABELS[item.mediaType]}</span>
      {open.pressed && <span className="astra-card-status" data-status="viendo">Seleccionado</span>}
      {children}
    </div>
    <div className="astra-card-body">
      <button type="button" className="astra-card-title" aria-label={open.label} aria-pressed={open.pressed} disabled={open.disabled} onClick={open.onClick}>{item.name}</button>
      <div className="astra-card-meta">{(item.year ?? "—") + " · " + LABELS[item.mediaType]}</div>
      <div className="astra-card-source">{providerName(item)}</div>
    </div>
  </div>;
}

/** Cuadrícula del catálogo con el marcador de Por ver en cada póster. */
function CatalogGrid({ items, onOpen, label }: { items: CatalogTitle[]; onOpen: (item: CatalogTitle) => void; label: string }) {
  const { controller, state } = usePersonalCollection();
  const pending = useRef<AbortController | null>(null);
  const [saving, setSaving] = useState("");
  const [error, setError] = useState("");
  const titles = new Map(state.titles.map(item => [catalogTitleKey(item), item.id]));
  const ratings = new Set(state.ratings.map(row => row.title_id));
  const watchlist = new Set(state.states.filter(row => row.in_watchlist).map(row => row.title_id));
  useEffect(() => () => pending.current?.abort(), []);

  async function changeWatchlist(item: CatalogTitle, currentId: string | undefined, desired: boolean) {
    if (pending.current) return;
    const abort = new AbortController();
    pending.current = abort;
    setSaving(catalogTitleKey(item)); setError("");
    try {
      let id = currentId;
      if (!id) {
        const client = getSupabaseClient();
        if (!client) throw new CatalogRequestError();
        const result = await requestCatalog(client, { action: "detail", provider: item.provider, mediaType: item.mediaType,
          id: item.externalId, language: "es-ES" }, abort.signal);
        if (result.data.action !== "detail" || !result.data.registration) throw new CatalogRequestError();
        id = result.data.registration.id;
      }
      if (!abort.signal.aborted) await controller.collection(id, "in_watchlist", desired);
    } catch (error) {
      if (!abort.signal.aborted) setError(error instanceof CatalogRequestError ? error.message : "No pudimos actualizar Por ver.");
    } finally {
      pending.current = null;
      if (!abort.signal.aborted) setSaving("");
    }
  }

  const locked = !!saving || state.busy || state.status !== "ready";
  return <>
    {error && <div className="catalog-errors"><p role="alert">{error}</p></div>}
    {saving && <p className="personal-notice" role="status">Actualizando Por ver…</p>}
    <section className="astra-grid" aria-label={label}>{items.map((item, index) => {
      const key = catalogTitleKey(item);
      const id = titles.get(key);
      const saved = !!id && watchlist.has(id);
      const rated = !!id && ratings.has(id);
      return <CatalogCard key={key} item={item} index={index} open={{ label: `Ver información de ${item.name}`, onClick: () => onOpen(item) }}>
        <button type="button" className="astra-card-fav astra-card-save" title={saved ? "Quitar de Por ver" : "Añadir a Por ver"}
          aria-label={`${saved ? "Quitar de" : "Añadir a"} Por ver: ${item.name}`} aria-pressed={saved}
          disabled={locked || (!saved && rated)} onClick={event => { event.stopPropagation(); void changeWatchlist(item, id, !saved); }}>
          <svg width="15" height="15" viewBox="0 0 24 24" fill={saved ? "currentColor" : "none"} stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={BOOKMARK} /></svg>
        </button>
      </CatalogCard>;
    })}</section>
  </>;
}

export type CatalogSelection = {
  choose: (item: CatalogTitle) => void;
  selected: (item: CatalogTitle) => boolean;
  busy: boolean;
};

const ATTRIBUTION = "Datos de TMDB y AniList. Este producto utiliza la API de TMDB, pero no está avalado ni certificado por TMDB.";

export function CatalogSearch({ controller, onRecommendations, selection }: {
  controller: CatalogSearchController;
  onRecommendations?: () => void;
  /** Modo selector: elige títulos para una lista en lugar de abrir su ficha. */
  selection?: CatalogSelection;
}) {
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
  // Sin búsqueda, Descubrir abre con los títulos populares de cada fuente.
  useEffect(() => { if (!selection) controller.browseIfIdle(); }, [controller, selection]);
  const pending = state.status === "waiting" || state.status === "loading";
  const browsing = !state.query.trim();
  return <section className="catalog-search" aria-label="Buscar en el catálogo">
    {selection ? <div className="astra-select-search"><CatalogSearchBar controller={controller} /></div> : <div className="astra-screen-head">
      <div>
        <h1 className="astra-screen-title" tabIndex={-1}>Descubrir</h1>
        <p className="astra-screen-sub">Busca cualquier título y añádelo a tu lista o puntúalo al momento.</p>
      </div>
      {onRecommendations && <button type="button" className="astra-pressable astra-back-pill" onClick={onRecommendations}>
        <svg width="15" height="15" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 2.5c.6 4.6 2.9 6.9 7.5 7.5-4.6.6-6.9 2.9-7.5 7.5-.6-4.6-2.9-6.9-7.5-7.5 4.6-.6 6.9-2.9 7.5-7.5Z" /></svg>
        Recomendaciones</button>}
    </div>}
    <p className="astra-search-help" id="catalog-query-help" role={state.validation ? "alert" : undefined}>
      {state.validation || "Escribe al menos 2 caracteres para buscar en el catálogo."}</p>
    <section className="astra-filter-chips astra-chip-section">
      <div>
        <div className="astra-filter-title">Tipo</div>
        <div className="astra-filter-chip-row" role="group" aria-label="Tipo de catálogo">
          {KIND_FILTERS.map(([kind, label]) => <button key={kind} type="button" aria-pressed={state.kind === kind}
            className="astra-pressable astra-filter-chip" onClick={() => controller.search(state.query, kind)}>{label}</button>)}
          {state.kind !== "all" && <button type="button" className="astra-pressable astra-filter-chip astra-filter-reset"
            onClick={() => controller.search(state.query, "all")}>Restablecer tipo</button>}
        </div>
      </div>
    </section>
    {state.status === "idle" && (!browsing || !!selection) && <EmptyState title="Busca por título" text="Escribe al menos 2 caracteres para buscar." />}
    {pending && <LoadingState label={browsing ? "Cargando títulos populares…" : state.status === "waiting" ? "Preparando búsqueda…" : "Buscando en el catálogo…"} cards={6} />}
    {!!state.errors.length && <RetrySources key={state.errors.map(error => error.retryAt).join(":")} errors={state.errors} busy={state.loadingMore} onRetry={() => controller.retry()} />}
    {!selection && <PersonalFeedback />}
    {state.status === "ready" && <div aria-busy={state.loadingMore}>
      {!!state.items.length && <>
        <h2 ref={resultsHeading} tabIndex={-1} className="astra-section-heading">{browsing ? `Populares en el catálogo (${state.items.length})` : `Resultados cargados (${state.items.length})`}</h2>
        {selection ? <section className="astra-grid" aria-label="Resultados del catálogo">{state.items.map((item, index) => {
          const checked = selection.selected(item);
          return <CatalogCard key={catalogTitleKey(item)} item={item} index={index}
            open={{ label: `${checked ? "Quitar selección de" : "Seleccionar"} ${item.name}`, pressed: checked, disabled: selection.busy, onClick: () => selection.choose(item) }} />;
        })}</section> : <CatalogGrid items={state.items} onOpen={setSelected} label="Resultados del catálogo" />}
      </>}
      {!state.items.length && !state.errors.length && <EmptyState title={browsing && !state.hasMore ? "Sin títulos populares disponibles" : "Sin resultados"}
        text={state.hasMore ? "Puedes consultar más resultados." : browsing ? "El proveedor no devolvió títulos de este tipo." : "Prueba con otro nombre o selecciona otro tipo de título."} />}
      {state.loadingMore && <LoadingState label="Cargando más resultados…" />}
      {state.hasMore && <button ref={more} type="button" disabled={state.loadingMore} className="astra-pressable astra-load-more"
        onClick={() => { restoreMoreFocus.current = true; controller.loadMore(); }}>Cargar más resultados</button>}
    </div>}
    <p className="catalog-attribution">{ATTRIBUTION}</p>
    {!selection && selected && <CatalogInformation key={catalogTitleKey(selected)} item={selected} onClose={() => setSelected(null)} />}
  </section>;
}

/** Sugerencias populares del mismo tipo que uno de los títulos mejor puntuados. */
export function CatalogRecommendations({ onBack }: { onBack: () => void }) {
  const { state: collection } = usePersonalCollection();
  const [controller] = useState(() => new CatalogSearchController((request, signal) => {
    const client = getSupabaseClient();
    return client ? requestCatalog(client, request, signal) : Promise.reject(new CatalogRequestError());
  }));
  const catalog = useSyncExternalStore(controller.subscribe, controller.getSnapshot, controller.getSnapshot);
  const [selected, setSelected] = useState<CatalogTitle | null>(null);
  const rated = new Set(collection.ratings.map(row => row.title_id));
  const saved = new Set(collection.states.filter(row => row.in_watchlist).map(row => row.title_id));
  const favorites = new Set(collection.favorites.map(row => row.title_id));
  const excluded = new Set(collection.titles.filter(item => rated.has(item.id) || saved.has(item.id) || favorites.has(item.id)).map(catalogTitleKey));
  const preferred = collection.titles
    .map(title => ({ title, score: personalAverage(collection.ratings.filter(row => row.title_id === title.id)) ?? 0 }))
    .filter(item => item.score >= 4)
    .sort((a, b) => b.score - a.score || a.title.name.localeCompare(b.title.name, "es"))[0]?.title;
  const kind = preferred?.mediaType;
  const candidates = catalog.items.filter(item => !excluded.has(catalogTitleKey(item)));
  useEffect(() => () => controller.cancel(), [controller]);
  useEffect(() => { if (kind) controller.search("", kind); }, [controller, kind]);

  return <section aria-label="Recomendaciones">
    <div className="astra-screen-head">
      <div>
        <button type="button" onClick={onBack} className="astra-pressable astra-back-pill">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M15 5l-7 7 7 7" /></svg>
          Volver a Descubrir
        </button>
        <h1 className="astra-screen-title" tabIndex={-1}>Recomendaciones</h1>
        {preferred && <p className="astra-screen-sub">Títulos populares del mismo tipo que «{preferred.name}», una de tus historias mejor puntuadas.</p>}
      </div>
    </div>
    <PersonalFeedback />
    {collection.status === "loading" && <LoadingState label="Cargando tus notas…" />}
    {collection.status === "ready" && (preferred ? <>
      {catalog.status !== "ready" && <LoadingState label="Buscando sugerencias por tipo…" cards={6} />}
      {!!catalog.errors.length && <RetrySources key={catalog.errors.map(error => error.retryAt).join(":")} errors={catalog.errors}
        busy={catalog.loadingMore} onRetry={() => controller.retry()} />}
      {!!candidates.length && <CatalogGrid items={candidates} onOpen={setSelected} label="Sugerencias" />}
      {catalog.status === "ready" && !candidates.length && !catalog.errors.length &&
        <EmptyState title="Sin sugerencias en esta página" text="Puedes seguir explorando el catálogo." />}
      {catalog.hasMore && <button type="button" className="astra-pressable astra-load-more" disabled={catalog.loadingMore}
        onClick={() => controller.loadMore()}>{catalog.loadingMore ? "Cargando…" : "Cargar más sugerencias"}</button>}
      <p className="catalog-attribution">{ATTRIBUTION}</p>
    </> : <EmptyState title="Aún faltan notas" text="Puntúa un título con 4 estrellas o más para ver sugerencias populares del mismo tipo."
      action={<button type="button" className="astra-pressable astra-back-pill" onClick={onBack}>Explorar el catálogo</button>} />)}
    {selected && <CatalogInformation key={catalogTitleKey(selected)} item={selected} onClose={() => setSelected(null)} />}
  </section>;
}
