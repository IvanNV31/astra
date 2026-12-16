"use client";

import { useEffect, useRef, useState, useSyncExternalStore, type CSSProperties, type ReactNode } from "react";
import { CatalogSearchController } from "@/lib/catalog-search";
import { CatalogRequestError, catalogTitleKey, requestCatalog, type CatalogTitle } from "@/lib/catalog-client";
import { RecommendationError, requestRecommendations, type RecommendationResponse } from "@/lib/recommendations";
import { getSupabaseClient } from "@/lib/supabase-client";
import { BackButton, EmptyState, LoadingState, PosterFill } from "./ui";
import { SearchBar } from "./search-bar";
import { PersonalFeedback, usePersonalCollection } from "./personal-collection";
import { useT } from "./i18n";

const LABELS = { movie: "Película", series: "Serie", anime: "Anime" };
function RetrySources({ errors, busy, onRetry }: { errors: { label: string; message: string; retryAt: number }[]; busy: boolean; onRetry: () => void }) {
  const [clock, setClock] = useState(() => Date.now());
  const { t } = useT();
  const deadline = Math.min(...errors.map(error => error.retryAt));
  useEffect(() => {
    const timer = setInterval(() => { const now = Date.now(); setClock(now); if (now >= deadline) clearInterval(timer); }, 1000);
    return () => clearInterval(timer);
  }, [deadline]);
  const seconds = Math.max(0, Math.ceil((deadline - clock) / 1000));
  return <div className="catalog-errors"><div role="alert">{errors.map(error => <p key={error.label}><strong>{t(error.label)}:</strong> {t(error.message)}</p>)}</div>
    <button type="button" disabled={busy || seconds > 0} onClick={onRetry}>{seconds > 0 ? t("Reintentar en {seconds} s", { seconds }) : t("Reintentar fuentes con error")}</button>
  </div>;
}
import { TitleDetail as CatalogInformation, usePrefetchDetail } from "./title-detail";
export { CatalogInformation };

const KIND_FILTERS = [["all", "Todas"], ["movie", "Películas"], ["series", "Series"], ["anime", "Animes"]] as const;

/** Barra de búsqueda de Descubrir: vive en la cabecera superior (o dentro del selector de títulos). */
export function CatalogSearchBar({ controller }: { controller: CatalogSearchController }) {
  const state = useSyncExternalStore(controller.subscribe, controller.getSnapshot, controller.getSnapshot);
  const history = [...new Set(state.history.map(entry => entry.query))];
  const { t } = useT();
  return <SearchBar inputId="catalog-query" value={state.query} maxLength={200} placeholder={t("Buscar películas y series…")} label={t("Buscar en el catálogo")}
    clearLabel={t("Limpiar búsqueda de catálogo")} invalid={!!state.validation} describedBy="catalog-query-help" history={history}
    onClearHistory={() => controller.clearHistory()} onChange={query => controller.search(query, state.kind)} />;
}

const BOOKMARK = "M6.5 4.5A2.5 2.5 0 0 1 9 2h6a2.5 2.5 0 0 1 2.5 2.5V21L12 17.7 6.5 21z";

function CatalogCard({ item, index, children, details, open }: { item: CatalogTitle; index: number; children?: ReactNode; details?: ReactNode; open: { label: string; pressed?: boolean; disabled?: boolean; onClick(): void } }) {
  const { t } = useT();
  const prefetch = usePrefetchDetail()(item);
  return <div className="astra-card" data-selected={open.pressed || undefined}>
    <div className="astra-card-poster" onClick={open.disabled ? undefined : open.onClick} {...(open.pressed === undefined ? prefetch : {})}>
      <PosterFill url={item.posterUrl} title={item.name} eager={index < 2} />
      <span className="astra-card-type" data-type={item.mediaType}>{t(LABELS[item.mediaType])}</span>
      {open.pressed && <span className="astra-card-status" data-status="viendo">{t("Seleccionado")}</span>}
      {children}
    </div>
    <div className="astra-card-body">
      <button type="button" className="astra-card-title" aria-label={open.label} aria-pressed={open.pressed} disabled={open.disabled} onClick={open.onClick}
        {...(open.pressed === undefined ? prefetch : {})}>{item.name}</button>
      <div className="astra-card-meta">{(item.year ?? "—") + " · " + t(LABELS[item.mediaType])}</div>
      {details}
    </div>
  </div>;
}

/** Cuadrícula del catálogo con el marcador de Por ver en cada póster. */
function CatalogGrid({ items, onOpen, label, explanations }: { items: CatalogTitle[]; onOpen: (item: CatalogTitle) => void; label: string;
  explanations?: Map<string, RecommendationResponse["data"]["items"][number]> }) {
  const { controller, state } = usePersonalCollection();
  const pending = useRef<AbortController | null>(null);
  const [saving, setSaving] = useState("");
  const [error, setError] = useState("");
  const { t, catalogLanguage, locale } = useT();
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
          id: item.externalId, language: catalogLanguage }, abort.signal);
        if (result.data.action !== "detail" || !result.data.registration) throw new CatalogRequestError();
        id = result.data.registration.id;
        controller.remember({ ...result.data.item, id, ratingMode: result.data.registration.ratingMode });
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
    {error && <div className="catalog-errors"><p role="alert">{t(error)}</p></div>}
    {saving && <p className="personal-notice" role="status">{t("Actualizando Por ver…")}</p>}
    <section className="astra-grid" aria-label={label}>{items.map((item, index) => {
      const key = catalogTitleKey(item);
      const id = titles.get(key);
      const saved = !!id && watchlist.has(id);
      const rated = !!id && ratings.has(id);
      const recommendation = explanations?.get(key);
      return <CatalogCard key={key} item={item} index={index} open={{ label: t("Ver información de {name}", { name: item.name }), onClick: () => onOpen(item) }}
        details={recommendation && <div className="astra-recommendation-reason"><p>{recommendation.explanation}</p>
          <small>{t("Basada en {titles}", { titles: recommendation.basedOn.map(ref => `«${ref.name}» (${ref.score.toLocaleString(locale, { maximumFractionDigits: 1 })}/5)`).join(", ") })}</small></div>}>
        <button type="button" className="astra-card-fav astra-card-save" title={t(saved ? "Quitar de Por ver" : "Añadir a Por ver")}
          aria-label={t(saved ? "Quitar de Por ver: {name}" : "Añadir a Por ver: {name}", { name: item.name })} aria-pressed={saved}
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
  const { t } = useT();
  const { state: collection } = usePersonalCollection();
  const rated = new Set(collection.ratings.map(row => row.title_id)).size;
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
  return <section className="catalog-search" aria-label={t("Buscar en el catálogo")}>
    {selection ? <div className="astra-select-search"><CatalogSearchBar controller={controller} /></div> : <div className="astra-screen-head">
      <div>
        <h1 className="astra-screen-title" tabIndex={-1}>{t("Descubrir")}</h1>
        <p className="astra-screen-sub">{t("Busca cualquier título y añádelo a tu lista o puntúalo al momento.")}</p>
      </div>
    </div>}
    {onRecommendations && !selection && <button type="button" className="astra-pressable astra-reco-card" onClick={onRecommendations}>
      <span className="astra-reco-icon" aria-hidden="true">
        <svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor"><path d="M12 2.5c.6 4.6 2.9 6.9 7.5 7.5-4.6.6-6.9 2.9-7.5 7.5-.6-4.6-2.9-6.9-7.5-7.5 4.6-.6 6.9-2.9 7.5-7.5Z" /><path d="M19 14.5c.25 1.9 1.1 2.75 3 3-1.9.25-2.75 1.1-3 3-.25-1.9-1.1-2.75-3-3 1.9-.25 2.75-1.1 3-3Z" opacity=".7" /></svg>
      </span>
      <span className="astra-reco-text">
        <strong>{t("Recomendaciones para ti")}</strong>
        <small>{rated >= 3 ? t("Basadas en tus {count} títulos puntuados", { count: rated })
          : t(3 - rated === 1 ? "Puntúa 1 título más para personalizarlas" : "Puntúa {count} títulos más para personalizarlas", { count: 3 - rated })}</small>
      </span>
      <span className="astra-reco-arrow" aria-hidden="true">
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"><path d="M5 12h14M13 6l6 6-6 6" /></svg>
      </span>
    </button>}
    <p className="astra-search-help" id="catalog-query-help" role={state.validation ? "alert" : undefined}>
      {t(state.validation || "Escribe al menos 2 caracteres para buscar en el catálogo.")}</p>
    <section className="astra-filter-chips astra-chip-section">
      <div>
        <div className="astra-filter-title">{t("Tipo")}</div>
        <div className="astra-filter-chip-row" role="group" aria-label={t("Tipo de catálogo")}>
          {KIND_FILTERS.map(([kind, label]) => <button key={kind} type="button" aria-pressed={state.kind === kind}
            className="astra-pressable astra-filter-chip" onClick={() => controller.search(state.query, kind)}>{t(label)}</button>)}
          {state.kind !== "all" && <button type="button" className="astra-pressable astra-filter-chip astra-filter-reset"
            onClick={() => controller.search(state.query, "all")}>{t("Restablecer tipo")}</button>}
        </div>
      </div>
    </section>
    {state.status === "idle" && (!browsing || !!selection) && <EmptyState title={t("Busca por título")} text={t("Escribe al menos 2 caracteres para buscar.")} />}
    {pending && <LoadingState label={t(browsing ? "Cargando títulos populares…" : state.status === "waiting" ? "Preparando búsqueda…" : "Buscando en el catálogo…")} cards={6} />}
    {!!state.errors.length && <RetrySources key={state.errors.map(error => error.retryAt).join(":")} errors={state.errors} busy={state.loadingMore} onRetry={() => controller.retry()} />}
    {!selection && <PersonalFeedback />}
    {state.status === "ready" && <div aria-busy={state.loadingMore}>
      {!!state.items.length && <>
        <h2 ref={resultsHeading} tabIndex={-1} className="astra-section-heading">{t(browsing ? "Populares en el catálogo ({count})" : "Resultados cargados ({count})", { count: state.items.length })}</h2>
        {selection ? <section className="astra-grid" aria-label={t("Resultados del catálogo")}>{state.items.map((item, index) => {
          const checked = selection.selected(item);
          return <CatalogCard key={catalogTitleKey(item)} item={item} index={index}
            open={{ label: t(checked ? "Quitar selección de {name}" : "Seleccionar {name}", { name: item.name }), pressed: checked, disabled: selection.busy, onClick: () => selection.choose(item) }} />;
        })}</section> : <CatalogGrid items={state.items} onOpen={setSelected} label={t("Resultados del catálogo")} />}
      </>}
      {!state.items.length && !state.errors.length && <EmptyState title={t(browsing && !state.hasMore ? "Sin títulos populares disponibles" : "Sin resultados")}
        text={t(state.hasMore ? "Puedes consultar más resultados." : browsing ? "El proveedor no devolvió títulos de este tipo." : "Prueba con otro nombre o selecciona otro tipo de título.")} />}
      {state.loadingMore && <LoadingState label={t("Cargando más resultados…")} />}
      {state.hasMore && <button ref={more} type="button" disabled={state.loadingMore} className="astra-pressable astra-load-more"
        onClick={() => { restoreMoreFocus.current = true; controller.loadMore(); }}>{t("Cargar más resultados")}</button>}
    </div>}
    <p className="catalog-attribution">{t(ATTRIBUTION)}</p>
    {!selection && selected && <CatalogInformation key={catalogTitleKey(selected)} item={selected} onClose={() => setSelected(null)} />}
  </section>;
}

/** AST-015/058: se genera al abrir; sin recomendaciones inventadas si falla el LLM. */
export function CatalogRecommendations({ onBack }: { onBack: () => void }) {
  const { state: collection } = usePersonalCollection();
  const { t } = useT();
  const [result, setResult] = useState<RecommendationResponse | null>(null);
  const [selected, setSelected] = useState<CatalogTitle | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<RecommendationError | null>(null);
  const [retryAt, setRetryAt] = useState(0);
  const [clock, setClock] = useState(0);
  const pending = useRef<AbortController | null>(null);
  const selection = useRef(1);
  const rated = new Set(collection.ratings.map(row => row.title_id));
  const excluded = new Set(collection.titles.filter(item => rated.has(item.id)).map(catalogTitleKey));
  const candidates = result?.data.items.filter(row => !excluded.has(catalogTitleKey(row.item))) ?? [];
  const basic = result?.data.mode === "basic";
  const insufficient = collection.status === "ready" && (rated.size < 3 || result?.data.status === "insufficient_history");
  useEffect(() => () => pending.current?.abort(), []);
  useEffect(() => {
    if (!retryAt) return;
    const timer = setInterval(() => { const now = Date.now(); setClock(now); if (now >= retryAt) clearInterval(timer); }, 1000);
    return () => clearInterval(timer);
  }, [retryAt]);
  const seconds = Math.max(0, Math.ceil((retryAt - clock) / 1000));
  async function generate(another = false) {
    if (pending.current) return;
    const abort = new AbortController(); pending.current = abort;
    if (another) selection.current = selection.current % 5 + 1;
    setBusy(true); setError(null); setResult(null); setSelected(null);
    try {
      const client = getSupabaseClient();
      if (!client) throw new RecommendationError();
      const value = await requestRecommendations(client, selection.current, abort.signal);
      if (!abort.signal.aborted) setResult(value);
    } catch (failure) {
      if (!abort.signal.aborted) {
        const safe = failure instanceof RecommendationError ? failure : new RecommendationError();
        setError(safe); setClock(Date.now()); setRetryAt(Date.now() + safe.retryAfter * 1000);
      }
    } finally { if (!abort.signal.aborted) { pending.current = null; setBusy(false); } }
  }
  // Al abrir la pantalla se genera la primera selección: no hace falta pulsar nada.
  const ready = collection.status === "ready" && !insufficient;
  const started = useRef(false);
  useEffect(() => {
    if (!ready || started.current) return;
    // La marca se pone al disparar, así un montaje doble de desarrollo no deja la pantalla sin generar.
    const frame = requestAnimationFrame(() => { started.current = true; void generate(); });
    return () => cancelAnimationFrame(frame);
  }, [ready]);
  const retryLabel = seconds > 0 ? t("Reintentar en {seconds} s", { seconds }) : t("Reintentar recomendaciones");
  return <section aria-label={t("Recomendaciones")} className="astra-reco">
    <BackButton label={t("Volver a Descubrir")} onClick={onBack} />
    <header className="astra-reco-head">
      <div>
        <h1 className="astra-screen-title" tabIndex={-1}>{t("Recomendaciones para ti")}</h1>
        <p className="astra-screen-sub">{rated.size >= 3 ? t("Basadas en tus {count} títulos puntuados", { count: rated.size }) : t("Puntúa al menos 3 títulos para recibir recomendaciones personales.")}</p>
      </div>
      {ready && !error && <button type="button" className="astra-pressable astra-reco-again" disabled={busy || !result}
        aria-busy={busy} onClick={() => void generate(true)}>
        {busy ? <span className="astra-spinner" style={{ "--spinner-size": "15px" } as CSSProperties} aria-hidden="true" />
          : <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M20 11a8 8 0 1 0-2.3 5.7" /><path d="M20 5v6h-6" /></svg>}
        {t("Otra selección")}</button>}
    </header>
    <PersonalFeedback />
    {collection.status === "loading" && <LoadingState label={t("Cargando tus notas…")} cards={6} />}
    {insufficient && <EmptyState title={t("Aún faltan notas")} text={t("Puntúa al menos 3 títulos para recibir recomendaciones personales.")}
      action={<button type="button" className="astra-pressable astra-back-pill" onClick={onBack}>{t("Explorar el catálogo")}</button>} />}
    {ready && <>
      {/* Un único aviso sobre cómo se hizo la selección. */}
      {result && !busy && (basic
        ? <p role="status" className="astra-ai-note" data-mode="basic">{t(result.data.fallbackReason === "quota_exhausted"
          ? "Se agotó la cuota gratuita de IA. Mostramos recomendaciones normales, sin IA."
          : "La IA no está disponible. Mostramos recomendaciones normales, sin IA.")}</p>
        : !!candidates.length && <details className="astra-ai-note">
          <summary><svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 2.5c.6 4.6 2.9 6.9 7.5 7.5-4.6.6-6.9 2.9-7.5 7.5-.6-4.6-2.9-6.9-7.5-7.5 4.6-.6 6.9-2.9 7.5-7.5Z" /></svg>
            {t("Hecho con IA a partir de tus notas · puede contener errores")}</summary>
          <p>{t("Con IA se envían títulos, géneros y notas a Google Gemini, sin tu nombre, correo ni @usuario. En su plan gratuito, Google puede usarlos para mejorar sus productos.")}</p>
        </details>)}
      {busy && <LoadingState label={t("Buscando y explicando recomendaciones…")} cards={6} />}
      {error && <div className="astra-reco-error" role="alert">
        <p>{t(error.message)}</p>
        <button type="button" className="astra-pressable astra-reco-again" disabled={busy || seconds > 0 || error.code === "unauthorized"}
          onClick={() => void generate(!!result)}>{retryLabel}</button>
      </div>}
      {!!candidates.length && !busy && <>
        <p role="status" className="sr-only">{t(candidates.length === 1 ? "1 recomendación personal" : "{count} recomendaciones personales", { count: candidates.length })}</p>
        <CatalogGrid items={candidates.map(row => row.item)} explanations={new Map(candidates.map(row => [catalogTitleKey(row.item), row]))}
          onOpen={setSelected} label={t(basic ? "Recomendaciones normales" : "Recomendaciones personales")} />
      </>}
      {result && !busy && result.data.status !== "insufficient_history" && !candidates.length && <EmptyState title={t("Sin candidatos nuevos en esta selección")} text={t("Solicita otra selección o explora el catálogo.")} />}
    </>}
    <p className="catalog-attribution">{t(ATTRIBUTION)}</p>
    {selected && <CatalogInformation key={catalogTitleKey(selected)} item={selected} onClose={() => setSelected(null)} />}
  </section>;
}
