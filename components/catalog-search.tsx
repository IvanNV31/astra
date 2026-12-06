"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import Image from "next/image";
import { ArrowRight, Bookmark, Sparkles, Image as ImageIcon, Search, X } from "lucide-react";
import { CatalogSearchController, type CatalogKind } from "@/lib/catalog-search";
import { CatalogRequestError, catalogTitleKey, requestCatalog, type CatalogTitle } from "@/lib/catalog-client";
import type { CatalogRegistration } from "@/supabase/functions/_shared/catalog-contract";
import { usePersonalCollection, PersonalFeedback } from "./personal-collection";
import { personalAverage, personalScore } from "@/lib/personal-collection";
import { getSupabaseClient } from "@/lib/supabase-client";
import { EmptyState, LoadingState, Modal } from "./ui";

const LABELS = { movie: "Película", series: "Serie", anime: "Anime" };
export function CatalogPoster({ item, decorative = false }: { item: CatalogTitle; decorative?: boolean }) {
  const [failed, setFailed] = useState(false);
  return <span className="catalog-poster">{item.posterUrl && !failed
    ? <Image src={item.posterUrl} alt={decorative ? "" : `Póster de ${item.name}`} width={200} height={300} unoptimized onError={() => setFailed(true)} />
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
  const { state } = usePersonalCollection();
  const [registration, setRegistration] = useState<CatalogRegistration | null>(null);
  const [detail, setDetail] = useState<CatalogTitle | null>(null);
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    const abort = new AbortController();
    const client = getSupabaseClient();
    if (client) void requestCatalog(client, { action: "detail", provider: item.provider, mediaType: item.mediaType, id: item.externalId, language: "es-ES" }, abort.signal)
      .then(result => { if (!abort.signal.aborted && result.data.action === "detail") { setDetail(result.data.item); setRegistration(result.data.registration ?? null); } })
      .catch(error => { if (!abort.signal.aborted) setError(error instanceof CatalogRequestError ? error.message : "No pudimos abrir este título. Inténtalo de nuevo."); });
    return () => abort.abort();
  }, [item.provider, item.mediaType, item.externalId, attempt]);
  return <Modal title="Información del título" onClose={onClose} wide>
    {error ? <div className="catalog-errors"><p role="alert">{error}</p><button className="button" onClick={() => { setError(""); setAttempt(value => value + 1); }}>Reintentar título</button></div>
      : !detail ? <LoadingState label="Cargando información del título…" /> : <>
        <div className="catalog-detail-heading"><CatalogPoster item={detail} /><div><span className="mini-label">{LABELS[detail.mediaType]}{detail.year ? ` · ${detail.year}` : ""}</span><h3>{detail.name}</h3>
          <p>{detail.genres.join(" · ")}</p>{detail.runtimeMinutes !== null && <p>{detail.runtimeMinutes} min</p>}
</div></div>
        {registration ? <TitlePersonalActions item={detail} registration={registration} /> : <p className="form-hint">Las acciones personales aún no están disponibles para este título.</p>}
        {state.status === "loading" && <LoadingState label="Cargando tus notas…" />}
        <p className="catalog-overview">{detail.overview || "Este título aún no tiene una sinopsis disponible."}</p>
        <a className="text-button" href={detail.sourceUrl} target="_blank" rel="noreferrer">Ver en {detail.provider === "tmdb" ? "TMDB" : "AniList"} <ArrowRight size={16} /></a>
      </>}
  </Modal>;
}

function RatingEditor({ titleId, seasonId, label }: { titleId: string; seasonId: string | null; label: string }) {
  const { controller, state } = usePersonalCollection();
  const saved = state.ratings.find(row => row.title_id === titleId && row.season_id === seasonId)?.score ?? null;
  return <RatingForm saved={saved} label={label} disabled={state.busy || state.status !== "ready"} onSave={value => controller.rate(titleId, seasonId, value)} />;
}
function RatingForm({ saved, label, disabled, onSave }: { saved: number | null; label: string; disabled: boolean; onSave: (value: number | null) => Promise<boolean> }) {
  const select = useRef<HTMLSelectElement>(null);
  const [draftState, setDraft] = useState({ saved, value: saved === null ? "" : String(saved) });
  // Track each confirmed transition, including null → score → null, without remounting
  // the focused control. Failed writes leave the user's unsaved choice available.
  if (draftState.saved !== saved) setDraft({ saved, value: saved === null ? "" : String(saved) });
  const draft = draftState.saved === saved ? draftState.value : saved === null ? "" : String(saved);
  const save = async (value: number | null) => {
    await onSave(value);
    requestAnimationFrame(() => { if (select.current?.isConnected && document.activeElement === document.body) select.current.focus({ preventScroll: true }); });
  };
  return <form className="personal-rating-form" onSubmit={event => { event.preventDefault(); if (draft) void save(Number(draft)); }}>
    <label>{label}<select ref={select} aria-label={`Nota: ${label}`} value={draft} disabled={disabled} onChange={event => setDraft({ saved, value: event.target.value })}><option value="">Sin puntuar</option>{Array.from({ length: 9 }, (_, index) => 1 + index / 2).map(value => <option key={value} value={value}>{value.toLocaleString("es")} ★</option>)}</select></label>
    <span>{personalScore(saved)}</span><button className="button primary" disabled={disabled || !draft || Number(draft) === saved}>Guardar nota</button>
    {saved !== null && <button type="button" className="button" disabled={disabled} onClick={() => void save(null)}>Quitar nota</button>}
  </form>;
}
function TitlePersonalActions({ item, registration }: { item: CatalogTitle; registration: CatalogRegistration }) {
  const { controller, state } = usePersonalCollection();
  const ratings = state.ratings.filter(row => row.title_id === registration.id);
  const collection = state.states.find(row => row.title_id === registration.id);
  const favorite = state.favorites.some(row => row.title_id === registration.id);
  const disabled = state.busy || state.status !== "ready";
  const ownLists = state.lists;
  return <section aria-label="Tus acciones personales" className="personal-actions">
    <h4>{registration.ratingMode === "season" ? "Tu promedio de temporadas" : "Tu nota"}: <span data-testid="personal-average">{personalScore(personalAverage(ratings))}</span></h4>
    <PersonalFeedback />
    {registration.ratingMode === "title" ? <RatingEditor titleId={registration.id} seasonId={null} label="Mi puntuación" /> : <>
      <h4>{item.provider === "anilist" ? "Entrada de AniList" : "Temporadas"}</h4>
      {item.provider === "anilist" && <p className="form-hint">Valoras esta entrega tal como aparece en AniList. Las continuaciones se encuentran como entradas separadas; no les asignamos números de temporada.</p>}
      {registration.seasons.length ? registration.seasons.map(season => <div className="personal-season" key={season.id}><h5>{season.name}</h5><p className="form-hint">{season.episodeCount === null ? "Episodios no disponibles" : `${season.episodeCount} episodios`}</p><RatingEditor titleId={registration.id} seasonId={season.id} label={season.name} /></div>)
        : <p>Este proveedor todavía no tiene temporadas disponibles para puntuar.</p>}
    </>}
    <div className="detail-actions"><button className="button" aria-pressed={favorite} disabled={disabled} onClick={() => void controller.favorite(registration.id)}>{favorite ? "Quitar de Favoritas" : "Añadir a Favoritas"}</button>
      <button className="button" aria-pressed={!!collection?.in_watchlist} disabled={disabled || (ratings.length > 0 && !collection?.in_watchlist)} onClick={() => void controller.collection(registration.id, "in_watchlist")}>{collection?.in_watchlist ? "Quitar de Por ver" : "Añadir a Por ver"}</button>
      {item.mediaType !== "movie" && <button className="button" aria-pressed={!!collection?.is_following} disabled={disabled} onClick={() => void controller.collection(registration.id, "is_following")}>{collection?.is_following ? "Dejar de seguir para calendario" : "Seguir para calendario"}</button>}</div>
    {!!ratings.length && <p className="form-hint">Los títulos puntuados salen de Por ver. Quitar una nota mantiene tus Favoritas y listas.</p>}
    <fieldset className="personal-save-lists" disabled={disabled}><legend>Guardar en tus listas</legend>{ownLists.length ? ownLists.map(list => <label key={list.id}><input type="checkbox" checked={state.items.some(row => row.list_id === list.id && row.title_id === registration.id)} disabled={list.owner_id !== controller.userId && !state.memberships.some(member => member.list_id === list.id && member.role === "editor")} onChange={event => void controller.listItem(registration.id, list.id, event.target.checked)} />{list.name}{list.owner_id !== controller.userId && <span className="form-hint"> · {state.memberships.some(member => member.list_id === list.id && member.role === "editor") ? "Edición" : "Lectura"}</span>}</label>) : <p className="form-hint">Crea tu primera lista en Mis listas para guardar este título.</p>}</fieldset>
  </section>;
}

function CatalogCard({ item, saved, rated, locked, onOpen, onWatchlist }: {
  item: CatalogTitle; saved: boolean; rated: boolean; locked: boolean;
  onOpen: () => void; onWatchlist: () => Promise<void>;
}) {
  return <article className="catalog-card">
    <button className="catalog-open" aria-label={`Ver información de ${item.name}`} onClick={onOpen}>
      <CatalogPoster item={item} /><strong>{item.name}</strong>
    </button>
    <span className="card-meta">{item.year ?? "Año no disponible"} · {LABELS[item.mediaType]}</span>
    <div className="catalog-card-meta">
      <span className="catalog-source">{item.provider === "tmdb" ? "TMDB" : "AniList"}</span>
      <button className="icon-button" title={saved ? "Quitar de Por ver" : "Añadir a Por ver"}
        aria-label={`${saved ? "Quitar de" : "Añadir a"} Por ver: ${item.name}`} aria-pressed={saved}
        disabled={locked || (!saved && rated)} onClick={() => void onWatchlist()}>
        <Bookmark size={18} fill={saved ? "currentColor" : "none"} />
      </button>
    </div>
  </article>;
}

function CatalogGrid({ items, onOpen }: { items: CatalogTitle[]; onOpen: (item: CatalogTitle) => void }) {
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

  return <>
    {error && <p className="catalog-errors" role="alert">{error}</p>}
    {saving && <p role="status">Actualizando Por ver…</p>}
    <div className="title-grid">{items.map(item => {
      const key = catalogTitleKey(item);
      const id = titles.get(key);
      const saved = !!id && watchlist.has(id);
      return <CatalogCard key={key} item={item} saved={saved} rated={!!id && ratings.has(id)}
        locked={!!saving || state.busy || state.status !== "ready"} onOpen={() => onOpen(item)}
        onWatchlist={() => changeWatchlist(item, id, !saved)} />;
    })}</div>
  </>;
}

type CatalogSelection = {
  choose: (item: CatalogTitle) => void;
  selected: (item: CatalogTitle) => boolean;
  busy: boolean;
};

export function CatalogSearch({ controller, onRecommendations, selection }: {
  controller: CatalogSearchController;
  onRecommendations?: () => void;
  selection?: CatalogSelection;
}) {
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
  useEffect(() => { if (!selection) controller.browseIfIdle(); }, [controller, selection]);
  const pending = state.status === "waiting" || state.status === "loading";
  const browsing = !state.query.trim();
  const change = (query: string, kind: CatalogKind = state.kind) => controller.search(query, kind);
  return <section className="catalog-search" aria-label="Buscar en el catálogo">
    <header className="page-heading"><div><span className="eyebrow">ENCUENTRA TU PRÓXIMA HISTORIA</span><h1 tabIndex={-1}>{selection ? "Seleccionar títulos" : "Descubrir"}</h1><p>Busca películas, series y anime en el catálogo.</p></div>
      {onRecommendations && <button className="button" onClick={onRecommendations}><Sparkles size={16} />Recomendaciones</button>}
    </header>
    <label className="sr-only" htmlFor="catalog-query">Buscar en el catálogo</label>
    <div className="search-field"><Search size={18} aria-hidden="true" /><input id="catalog-query" ref={input} type="search" autoComplete="off" placeholder="Buscar películas, series o anime…" value={state.query} maxLength={200}
      aria-describedby="catalog-query-help" aria-invalid={!!state.validation} onChange={event => change(event.target.value)} />
      {state.query && <button className="icon-button" aria-label="Limpiar búsqueda de catálogo" onClick={() => { change(""); input.current?.focus(); }}><X size={16} /></button>}</div>
    <p className="form-hint" id="catalog-query-help">{state.validation || "Escribe al menos 2 caracteres. Esta búsqueda consulta el catálogo; tu colección tiene su propio buscador."}</p>
    <div className="filters" role="group" aria-label="Tipo de catálogo">{([['all', 'Todas'], ['movie', 'Películas'], ['series', 'Series'], ['anime', 'Animes']] as const).map(([kind, label]) =>
      <button key={kind} aria-pressed={state.kind === kind} className={state.kind === kind ? "active" : ""} onClick={() => change(state.query, kind)}>{label}</button>)}
      {state.kind !== "all" && <button onClick={() => change(state.query, "all")}>Restablecer tipo</button>}</div>
    {browsing && !!state.history.length && <section className="catalog-history" aria-label="Búsquedas recientes">
      <div className="section-heading"><h2>Búsquedas recientes</h2><button className="text-button" onClick={() => controller.clearHistory()}>Borrar historial</button></div>
      <div>{state.history.map(entry => <button className="button" key={`${entry.kind}:${entry.query}`} onClick={() => { change(entry.query, entry.kind); input.current?.focus(); }}>{entry.query}</button>)}</div>
    </section>}
    {state.status === "idle" && (!browsing || !!selection) && <EmptyState title="Busca por título" text="Escribe al menos 2 caracteres para buscar." />}
    {pending && <LoadingState label={browsing ? "Cargando títulos populares…" : state.status === "waiting" ? "Preparando búsqueda…" : "Buscando en el catálogo…"} cards={6} />}
    {!!state.errors.length && <RetrySources key={state.errors.map(error => error.retryAt).join(":")} errors={state.errors} busy={state.loadingMore} onRetry={() => controller.retry()} />}
    {!selection && <PersonalFeedback />}
    {state.status === "ready" && <div aria-busy={state.loadingMore}>
      {!!state.items.length && <>
        <h2 ref={resultsHeading} tabIndex={-1} className="catalog-result-heading">{browsing ? `Populares en el catálogo (${state.items.length})` : `Resultados cargados (${state.items.length})`}</h2>
        {selection ? <div className="title-grid">{state.items.map(item => {
          const checked = selection.selected(item);
          return <article className="catalog-card" key={catalogTitleKey(item)}>
            <button className="catalog-open" disabled={selection.busy} aria-pressed={checked}
              aria-label={`${checked ? "Quitar selección de" : "Seleccionar"} ${item.name}`} onClick={() => selection.choose(item)}>
              <CatalogPoster item={item} /><strong>{item.name}</strong>
            </button>
            <span className="card-meta">{item.year ?? "Año no disponible"} · {LABELS[item.mediaType]}</span>
            <span className="catalog-source">{item.provider === "tmdb" ? "TMDB" : "AniList"}</span>
          </article>;
        })}</div> : <CatalogGrid items={state.items} onOpen={setSelected} />}
      </>}
      {!state.items.length && !state.errors.length && <EmptyState title={browsing && !state.hasMore ? "Sin títulos populares disponibles" : "Sin resultados"}
        text={state.hasMore ? "Puedes consultar más resultados." : browsing ? "El proveedor no devolvió títulos de este tipo." : "Prueba con otro nombre o selecciona otro tipo de título."} />}
      {state.loadingMore && <LoadingState label="Cargando más resultados…" />}
      {state.hasMore && <button ref={more} disabled={state.loadingMore} className="button catalog-more" onClick={() => { restoreMoreFocus.current = true; controller.loadMore(); }}>Cargar más resultados</button>}
    </div>}
    <p className="catalog-attribution">Datos de TMDB y AniList. Este producto utiliza la API de TMDB, pero no está avalado ni certificado por TMDB.</p>
    {!selection && selected && <CatalogInformation key={catalogTitleKey(selected)} item={selected} onClose={() => setSelected(null)} />}
  </section>;
}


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
  useEffect(() => {
    if (kind) controller.search("", kind);
  }, [controller, kind]);

  return <section aria-label="Recomendaciones">
    <header className="page-heading"><div><h1 tabIndex={-1}>Recomendaciones</h1></div>
      <button className="button" onClick={onBack}>Volver a Descubrir</button>
    </header>
    <PersonalFeedback />
    {collection.status === "loading" && <LoadingState label="Cargando tus notas…" />}
    {collection.status === "ready" && (preferred ? <>
      <p className="form-hint">Busca títulos populares del mismo tipo que «{preferred.name}», una de tus historias mejor puntuadas.</p>
      {catalog.status !== "ready" && <LoadingState label="Buscando sugerencias por tipo…" cards={6} />}
      {!!catalog.errors.length && <RetrySources key={catalog.errors.map(error => error.retryAt).join(":")} errors={catalog.errors}
        busy={catalog.loadingMore} onRetry={() => controller.retry()} />}
      {!!candidates.length && <CatalogGrid items={candidates} onOpen={setSelected} />}
      {catalog.status === "ready" && !candidates.length && !catalog.errors.length &&
        <EmptyState title="Sin sugerencias en esta página" text="Puedes seguir explorando el catálogo." />}
      {catalog.hasMore && <button className="button catalog-more" disabled={catalog.loadingMore}
        onClick={() => controller.loadMore()}>{catalog.loadingMore ? "Cargando…" : "Cargar más sugerencias"}</button>}
      <p className="catalog-attribution">Datos de TMDB y AniList. Este producto utiliza la API de TMDB, pero no está avalado ni certificado por TMDB.</p>
    </> : <EmptyState title="Aún faltan notas" text="Puntúa un título con 4 estrellas o más para ver sugerencias populares del mismo tipo."
      action={<button className="button" onClick={onBack}>Explorar el catálogo</button>} />)}
    {selected && <CatalogInformation key={catalogTitleKey(selected)} item={selected} onClose={() => setSelected(null)} />}
  </section>;
}
