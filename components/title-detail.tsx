"use client";

import { useEffect, useRef, useState } from "react";
import { CatalogRequestError, catalogTitleKey, peekCatalog, requestCatalog, type CatalogLanguage, type CatalogRequest, type CatalogTitle } from "@/lib/catalog-client";
import type { CatalogRegistration } from "@/supabase/functions/_shared/catalog-contract";
import { titleAverage } from "@/lib/personal-collection";
import { genreLabel } from "@/lib/i18n";
import { getSupabaseClient } from "@/lib/supabase-client";
import { usePersonalCollection, PersonalFeedback } from "./personal-collection";
import { Modal } from "./ui";
import { StarRow } from "./star-row";
import { useT } from "./i18n";
import { RatingCard, SeriesRatingsPanel } from "./series-ratings";
import { RatingSheet } from "./rating-sheet";
import { posterSize } from "@/lib/poster-size";

// Ficha a pantalla completa: barra superior, fondo, identidad,
// estado de visionado, panel de puntuación, historia y barra inferior en móvil.
// Reseñas, comunidad, amigos, tráiler y cine quedan fuera de la entrega.
const TYPE_LABEL = { movie: "Película", series: "Serie", anime: "Anime" } as const;
const BOOKMARK = "M6 4.8A2.8 2.8 0 0 1 8.8 2h6.4A2.8 2.8 0 0 1 18 4.8V21l-6-3.6L6 21z";
const HEART = "M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1-1.1a5.5 5.5 0 0 0-7.8 7.8l1 1L12 21l7.8-7.6 1-1a5.5 5.5 0 0 0 0-7.8z";
const EYE = <><path d="M2 12s3.5-6 10-6 10 6 10 6-3.5 6-10 6-10-6-10-6z" /><circle cx="12" cy="12" r="3" /></>;

function Synopsis({ text }: { text: string }) {
  const ref = useRef<HTMLParagraphElement>(null);
  const [expanded, setExpanded] = useState(false);
  const [clamped, setClamped] = useState(false);
  const { t } = useT();
  useEffect(() => {
    const element = ref.current;
    if (!element || expanded || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(() => setClamped(element.scrollHeight > element.clientHeight + 1));
    observer.observe(element);
    return () => observer.disconnect();
  }, [expanded]);
  return <>
    <p ref={ref} className="astra-detail-synopsis" data-expanded={expanded}>{text}</p>
    {(clamped || expanded) && <button type="button" className="astra-detail-synopsis-toggle" aria-expanded={expanded}
      onClick={() => setExpanded(value => !value)}>{t(expanded ? "Mostrar menos" : "Leer más")}</button>}
  </>;
}

/** Pide la ficha antes de abrirla (al pasar el ratón, enfocar o tocar un póster), como el original. */
export function prefetchTitleDetail(item: Pick<CatalogTitle, "provider" | "mediaType" | "externalId">, language: CatalogLanguage) {
  const client = getSupabaseClient();
  if (client) void requestCatalog(client, { action: "detail", provider: item.provider, mediaType: item.mediaType, id: item.externalId, language }).catch(() => {});
}
/** Props para un póster o botón que abre la ficha: precarga en hover, foco y al empezar a tocar. */
export function usePrefetchDetail() {
  const { catalogLanguage } = useT();
  return (item: Pick<CatalogTitle, "provider" | "mediaType" | "externalId">) => {
    const prefetch = () => prefetchTitleDetail(item, catalogLanguage);
    return { onPointerEnter: prefetch, onPointerDown: prefetch, onFocus: prefetch };
  };
}

function Skeleton({ style }: { style?: React.CSSProperties }) {
  return <div className="astra-skeleton" style={{ borderRadius: 12, ...style }} />;
}

export function TitleDetail({ item, onClose }: { item: CatalogTitle; onClose: () => void }) {
  const { controller, state } = usePersonalCollection();
  const { t, lang, locale, catalogLanguage } = useT();
  const fmt = (value: number) => value.toLocaleString(locale, { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  // La última ficha conocida pinta al instante; la consulta la actualiza sin volver al esqueleto.
  const detailRequest = (): CatalogRequest => ({ action: "detail", provider: item.provider, mediaType: item.mediaType, id: item.externalId, language: catalogLanguage });
  const [known] = useState(() => { const value = peekCatalog(detailRequest()); return value?.data.action === "detail" ? value.data : null; });
  // Un título de tu colección ya trae su id y su modo de nota: se puede puntuar sin esperar al catálogo.
  const stored = "id" in item && typeof item.id === "string" ? item as CatalogTitle & { id: string; ratingMode: string }
    : state.titles.find(row => catalogTitleKey(row) === catalogTitleKey(item));
  const [registration, setRegistration] = useState<CatalogRegistration | null>(() => known?.registration
    ?? (stored?.ratingMode === "title" ? { id: stored.id, ratingMode: "title", seasons: [] } : null));
  const [detail, setDetail] = useState<CatalogTitle | null>(known?.item ?? null);
  const [pending, setPending] = useState(true);
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);
  const [compact, setCompact] = useState(false);
  const [listsOpen, setListsOpen] = useState(false);
  const [rateOpen, setRateOpen] = useState(false);
  const ref = useRef<HTMLDialogElement>(null);
  const ratingRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const abort = new AbortController();
    const client = getSupabaseClient();
    if (client) void requestCatalog(client, detailRequest(), abort.signal)
      .then(result => {
        if (abort.signal.aborted || result.data.action !== "detail") return;
        const found = result.data.registration ?? null;
        setDetail(result.data.item); setRegistration(found); setPending(false);
        if (found) controller.remember({ ...result.data.item, id: found.id, ratingMode: found.ratingMode });
      })
      .catch(reason => {
        if (abort.signal.aborted) return;
        setPending(false);
        if (!known) setError(reason instanceof CatalogRequestError ? reason.message : "No pudimos abrir este título. Inténtalo de nuevo.");
      });
    return () => abort.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- detailRequest/known derive from item and catalogLanguage.
  }, [item.provider, item.mediaType, item.externalId, attempt, catalogLanguage, controller]);

  useEffect(() => {
    const dialog = ref.current;
    const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    if (dialog && !dialog.open) dialog.showModal();
    dialog?.querySelector<HTMLElement>(".astra-detail-back")?.focus({ preventScroll: true });
    return () => {
      dialog?.close();
      queueMicrotask(() => { if (!document.querySelector("dialog[open]") && opener?.isConnected) opener.focus({ preventScroll: true }); });
    };
  }, []);

  const title = detail ?? stored ?? item;
  // Lo que ya se sabe del título (colección o resultado de búsqueda) se pinta sin esperar.
  const basics = !!detail || !!stored;
  const fatal = !!error && !basics;
  const loading = !detail && !error;
  const storyLoading = loading && !title.overview;
  const ratingsLoading = !registration && pending;
  const id = registration?.id ?? stored?.id ?? null;
  const ratings = id ? state.ratings.filter(row => row.title_id === id) : [];
  const average = id ? titleAverage(state, id) : null;
  const collection = id ? state.states.find(row => row.title_id === id) : undefined;
  const favorite = !!id && state.favorites.some(row => row.title_id === id);
  const watchlist = !!collection?.in_watchlist;
  const following = !!collection?.is_following;
  const rated = ratings.length > 0;
  const disabled = !id || state.busy || state.status !== "ready";
  // Listas propias y compartidas; las de solo lectura se muestran pero no se pueden cambiar.
  const pickerLists = state.lists;
  const listRole = (list: (typeof pickerLists)[number]) => list.owner_id === controller.userId ? "owner"
    : state.memberships.find(member => member.list_id === list.id)?.role === "editor" ? "editor" : "viewer";
  const inList = !!id && state.items.some(row => row.title_id === id && pickerLists.some(list => list.id === row.list_id));
  const series = title.mediaType !== "movie";
  const meta = [title.year ?? "—", title.mediaType === "movie" && title.runtimeMinutes ? `${title.runtimeMinutes} min` : null,
    series && title.seasonCount ? t(title.seasonCount === 1 ? "{count} temporada" : "{count} temporadas", { count: title.seasonCount }) : null].filter(Boolean);
  const released = title.releaseDate && /^\d{4}-\d{2}-\d{2}$/.test(title.releaseDate)
    ? new Date(`${title.releaseDate}T12:00:00`).toLocaleDateString(locale, { day: "numeric", month: "long", year: "numeric" }) : title.year ? String(title.year) : null;
  const facts = ([
    [t("Tipo"), t(TYPE_LABEL[title.mediaType])],
    [t("Estreno"), released],
    [t("Duración"), title.mediaType === "movie" && title.runtimeMinutes ? `${title.runtimeMinutes} min` : null],
    [t("Temporadas"), series && title.provider === "tmdb" && title.seasonCount ? String(title.seasonCount) : null],
    [t("Episodios"), series && title.episodeCount ? String(title.episodeCount) : null],
    [t("Título original"), title.originalName && title.originalName !== title.name ? title.originalName : null],
  ] as const).filter((row): row is readonly [string, string] => !!row[1]);
  const rate = (seasonId: string | null, value: number) => {
    if (!id) return;
    const saved = state.ratings.find(row => row.title_id === id && row.season_id === seasonId)?.score ?? null;
    void controller.rate(id, seasonId, saved === value ? null : value);
  };
  const focusRating = () => {
    // En móvil la valoración vive en su propia hoja; en PC se enfoca el panel.
    if (window.matchMedia("(max-width: 1023px)").matches) { setRateOpen(true); return; }
    ratingRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
    ratingRef.current?.querySelector<HTMLElement>("[role='slider']")?.focus({ preventScroll: true });
  };
  const toggleWatchlist = () => { if (id) void controller.collection(id, "in_watchlist"); };
  const toggleFavorite = () => { if (id) void controller.favorite(id); };
  const toggleFollowing = () => { if (id) void controller.collection(id, "is_following"); };
  const watchState = following ? "watching" : rated ? "watched" : "none";
  const listButton = pickerLists.length > 0;

  const retry = () => { setError(""); setPending(true); setAttempt(value => value + 1); };
  const ratingPanels = <>
              <PersonalFeedback />
              {ratingsLoading ? <section className="astra-rating-panel"><Skeleton style={{ height: 64 }} /></section>
                : !registration ? <section className="astra-rating-panel">{error ? <div className="astra-detail-error" role="alert">
                    <p>{t(error)}</p><button type="button" className="astra-pressable astra-detail-retry" onClick={retry}>{t("Reintentar título")}</button></div>
                  : <p className="astra-rating-hint">{t("Las acciones personales aún no están disponibles para este título.")}</p>}</section>
                  : registration.ratingMode === "title" ? <section className="astra-rating-panel" aria-label={t("Tu valoración")}>
                    <div className="astra-rating-panel-head"><h2>{t("Tu valoración")}</h2></div>
                    <RatingCard value={average} label={t("Nota: Mi puntuación")} disabled={disabled} onPick={value => rate(null, value)}
                      caption={t(average == null ? "Toca la mitad izquierda de una estrella para media nota." : "Tu valoración · toca tu nota para quitarla")} />
                  </section> : <SeriesRatingsPanel title={title} registration={registration} disabled={disabled} />}
              {rated && <p className="astra-rating-hint">{t("Los títulos puntuados salen de Por ver. Quitar una nota mantiene tus Favoritas y listas.")}</p>}
  </>;
  return <dialog ref={ref} className="astra-detail" aria-label={t("Ficha de {name}", { name: title.name })}
    onCancel={event => {
      // Las hojas anidadas (listas, valoración) gestionan su propio Escape; aquí solo cierra la ficha.
      event.preventDefault(); if (event.target === event.currentTarget) onClose();
    }}
    onScroll={event => { const next = event.currentTarget.scrollTop > 150; if (next !== compact) setCompact(next); }}>
    <div className="astra-detail-topbar" data-compact={compact}>
      <div className="astra-detail-toolbar">
        <button type="button" className="astra-detail-back astra-detail-icon astra-pressable" title={t("Volver")} aria-label={t("Volver")} onClick={onClose}>
          <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M15 5l-7 7 7 7" /></svg>
        </button>
        <span className="astra-detail-topbar-title" aria-hidden={!compact}>{title.name}</span>
        <div className="astra-detail-toolbar-actions">
          {listButton ? <button type="button" className="astra-detail-icon astra-pressable" data-saved={inList || watchlist} disabled={!id}
            title={t("Tus listas")} aria-label={t("Guardar en tus listas")} aria-haspopup="dialog" onClick={() => setListsOpen(true)}>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><path d="M4 6h9M4 11h9M4 16h6M18 10v8M14 14h8" /></svg>
          </button> : <button type="button" className="astra-detail-icon astra-pressable" disabled={disabled || (rated && !watchlist)}
            title={t(watchlist ? "Quitar de Por ver" : "Añadir a Por ver")} aria-label={t(watchlist ? "Quitar de Por ver" : "Añadir a Por ver")}
            aria-pressed={watchlist} onClick={toggleWatchlist}>
            <svg width="18" height="18" viewBox="0 0 24 24" fill={watchlist ? "currentColor" : "none"} stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={BOOKMARK} /></svg>
          </button>}
          <button type="button" className="astra-detail-icon astra-pressable" disabled={disabled}
            title={t(favorite ? "Quitar de Favoritas" : "Añadir a Favoritas")} aria-label={t(favorite ? "Quitar de Favoritas" : "Añadir a Favoritas")}
            aria-pressed={favorite} onClick={toggleFavorite}>
            <svg width="19" height="19" viewBox="0 0 24 24" fill={favorite ? "currentColor" : "none"} stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={HEART} /></svg>
          </button>
        </div>
      </div>
    </div>
    <div className="astra-detail-backdrop">
      {/* eslint-disable @next/next/no-img-element */}
      {title.posterUrl && <img src={posterSize(title.posterUrl, "w185")} alt="" className="astra-detail-backdrop-fallback" decoding="async" />}
      {title.backdropUrl && <img src={title.backdropUrl} alt="" className="astra-detail-backdrop-image" fetchPriority="high" />}
      {/* eslint-enable @next/next/no-img-element */}
      <div className="astra-detail-shade" />
    </div>

    <div className="astra-detail-content">
      <div className="astra-detail-identity">
        <div className="astra-detail-poster">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {title.posterUrl ? <img src={title.posterUrl} alt={t("Póster de {name}", { name: title.name })} className="astra-poster-img" />
            : <div className="astra-poster-fallback"><span>{title.name.slice(0, 2).toUpperCase()}</span></div>}
        </div>
        <div className="astra-detail-title">
          <span className="astra-eyebrow">{t(TYPE_LABEL[title.mediaType])}</span>
          <h1 tabIndex={-1}>{title.name}</h1>
          <p className="astra-detail-meta">{meta.join(" · ")}</p>
          {title.originalName && title.originalName !== title.name && <p className="astra-detail-byline">{title.originalName}</p>}
          {loading && !basics && <Skeleton style={{ height: 12, width: "58%", marginTop: 9 }} />}
        </div>
      </div>

      {fatal ? <div className="astra-detail-error" role="alert">
        <p>{t(error)}</p>
        <button type="button" className="astra-pressable astra-detail-retry" onClick={retry}>{t("Reintentar título")}</button>
      </div> : <>
        {series && <div className="astra-detail-actions">
          <div className="astra-detail-status" data-calendar={false}>
            <div className="astra-detail-segment" role="group" aria-label={t("Estado de visionado")}>
              <button type="button" className="astra-detail-action astra-pressable" aria-pressed={following} disabled={disabled} onClick={toggleFollowing}>
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{EYE}</svg>
                <span>{t("Viendo")}</span>
              </button>
              <button type="button" className="astra-detail-action astra-pressable" aria-pressed={rated} disabled={!id} onClick={focusRating}>
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M20 6 9 17l-5-5" /></svg>
                <span>{t("Visto")}</span>
              </button>
            </div>
          </div>
          <div className="astra-watchstate" data-state={watchState}>
            <div className="astra-watchstate-track" role="group" aria-label={t("Estado de visionado (móvil)")}>
              <span className="astra-watchstate-thumb" aria-hidden="true" />
              <button type="button" aria-pressed={following} disabled={disabled} onClick={toggleFollowing}>
                <svg className="astra-watchstate-eye" width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{EYE}</svg>
                {t("Viendo")}
              </button>
              <button type="button" aria-pressed={rated} disabled={!id} onClick={focusRating}>
                <svg className="astra-watchstate-check" width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M20 6 9 17l-5-5" pathLength={1} /></svg>
                {t("Visto")}
              </button>
            </div>
          </div>
          <p className="astra-watchstate-hint" data-on={following} aria-live="polite">
            {t(following ? "Los próximos estrenos salen en tu calendario." : "Marca Viendo para seguirla en tu calendario.")}</p>
        </div>}

        <div className="astra-detail-columns">
          <div className="astra-detail-primary">
            {/* Como en Astra original: tu valoración (y temporadas) encabeza la columna principal en PC.
                En móvil vive en la barra inferior y su hoja. */}
            <div className="astra-detail-ratings" ref={ratingRef}>
              {!rateOpen && ratingPanels}
            </div>

            <section className="astra-detail-story">
              <h2>{t("La historia")}</h2>
              {storyLoading && <div style={{ display: "flex", flexDirection: "column", gap: 8, marginTop: 22 }}>
                <Skeleton style={{ height: 14, width: "72%" }} /><Skeleton style={{ height: 14, width: "92%" }} /><Skeleton style={{ height: 14, width: "64%" }} />
              </div>}
              {!storyLoading && <Synopsis key={title.overview || "empty"} text={title.overview || t("Sin sinopsis disponible.")} />}
              {title.genres.length > 0 && <ul className="astra-detail-genres" aria-label={t("Géneros")}>{title.genres.map(genre => <li key={genre}>{genreLabel(lang, genre)}</li>)}</ul>}
            </section>
          </div>
          {/* Solo en PC: datos del título en la columna lateral fija. */}
          {facts.length > 0 && <aside className="astra-detail-secondary astra-detail-aside" aria-label={t("Datos")}>
            <section className="astra-detail-facts" aria-labelledby="astra-detail-facts-heading">
              <h2 id="astra-detail-facts-heading">{t("Datos")}</h2>
              <dl>{facts.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>
              <a className="astra-detail-source" href={title.sourceUrl} target="_blank" rel="noreferrer noopener">
                {t("Ver en {source}", { source: title.provider === "anilist" ? "AniList" : "TMDB" })}
                <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M7 17 17 7M8 7h9v9" /></svg>
              </a>
            </section>
          </aside>}
        </div>
      </>}
    </div>

    <div className="astra-detail-mobilebar">
      <button type="button" className="astra-detail-mobilebar-rate astra-pressable" disabled={!id} aria-haspopup="dialog"
        aria-label={`${t("Tu valoración")}: ${average == null ? t("Sin puntuar") : `${fmt(average)} / 5`}`} onClick={focusRating}>
        <span className="astra-mobilebar-copy">
          <small>{t("Tu valoración")}</small>
          {average != null ? <span className="astra-mobilebar-value"><StarRow value={average} size={14} /><b>{fmt(average)}</b></span>
            : <span className="astra-mobilebar-value"><b>{t("Puntuar")}</b></span>}
        </span>
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m6 15 6-6 6 6" /></svg>
      </button>
      {listButton ? <button type="button" className="astra-detail-mobilebar-icon astra-pressable" data-on={inList || watchlist} disabled={!id}
        aria-label={t("Guardar en tus listas")} aria-haspopup="dialog" onClick={() => setListsOpen(true)}>
        <svg width="21" height="21" viewBox="0 0 24 24" fill={inList || watchlist ? "currentColor" : "none"} stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={BOOKMARK} /></svg>
      </button> : <button type="button" className="astra-detail-mobilebar-icon astra-pressable" data-on={watchlist} aria-pressed={watchlist}
        disabled={disabled || (rated && !watchlist)} aria-label={t(watchlist ? "Quitar de Por ver" : "Añadir a Por ver")} onClick={toggleWatchlist}>
        <svg width="21" height="21" viewBox="0 0 24 24" fill={watchlist ? "currentColor" : "none"} stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={BOOKMARK} /></svg>
      </button>}
      <button type="button" className="astra-detail-mobilebar-icon astra-pressable" data-on={favorite} aria-pressed={favorite}
        disabled={disabled} aria-label={t(favorite ? "Quitar de Favoritas" : "Añadir a Favoritas")} onClick={toggleFavorite}>
        <svg width="21" height="21" viewBox="0 0 24 24" fill={favorite ? "currentColor" : "none"} stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={HEART} /></svg>
      </button>
    </div>

    {rateOpen && registration && <RatingSheet title={title} registration={registration} disabled={disabled} onClose={() => setRateOpen(false)} />}
    {listsOpen && id && <Modal title={title.name} onClose={() => setListsOpen(false)}>
      <p className="astra-sheet-sub">{t("Elige las listas que deben incluir este título.")}</p>
      <div className="astra-sheet-label">{t("Tus listas")}</div>
      <div className="astra-sheet-rows" role="group" aria-label={t("Guardar en tus listas")}>
        <button type="button" className="astra-sheet-row" role="checkbox" aria-checked={watchlist} aria-label={t("Por ver")}
          disabled={disabled || (rated && !watchlist)} onClick={toggleWatchlist}>
          <span className="astra-sheet-row-art astra-sheet-watchlist" aria-hidden="true">
            <svg width="19" height="19" viewBox="0 0 24 24" fill={watchlist ? "currentColor" : "none"} stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="M6.5 4.5A2.5 2.5 0 0 1 9 2h6a2.5 2.5 0 0 1 2.5 2.5V21L12 17.7 6.5 21z" /></svg>
          </span>
          <span className="astra-sheet-row-info"><strong>{t("Por ver")}</strong><small>{t("{count} títulos · Lista predeterminada", { count: state.states.filter(row => row.in_watchlist).length })}</small></span>
          <span aria-hidden="true" className="astra-sheet-mark" data-selected={watchlist}>{watchlist ? "✓" : ""}</span>
        </button>
        {pickerLists.map(list => {
        const selected = state.items.some(row => row.list_id === list.id && row.title_id === id);
        const count = state.items.filter(row => row.list_id === list.id).length;
        const role = listRole(list);
        const access = role === "owner" ? "" : ` · ${t(role === "editor" ? "Edición" : "Lectura")}`;
        return <button key={list.id} type="button" className="astra-sheet-row" role="checkbox" aria-checked={selected} aria-label={list.name + access}
          disabled={disabled || role === "viewer"} onClick={() => void controller.listItem(id, list.id, !selected)}>
          <span className="astra-sheet-row-art" aria-hidden="true">{Array.from(list.name.trim())[0]?.toLocaleUpperCase()}</span>
          <span className="astra-sheet-row-info"><strong>{list.name}</strong><small>{t(count === 1 ? "{count} título" : "{count} títulos", { count })}{access}</small></span>
          <span aria-hidden="true" className="astra-sheet-mark" data-selected={selected}>{selected ? "✓" : ""}</span>
        </button>;
      })}
        {rated && !watchlist && <p className="astra-sheet-sub">{t("Los títulos puntuados salen de Por ver.")}</p>}
      </div>
      <PersonalFeedback />
    </Modal>}
  </dialog>;
}
