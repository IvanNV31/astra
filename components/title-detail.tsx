"use client";

import { useEffect, useRef, useState } from "react";
import { CatalogRequestError, requestCatalog, type CatalogTitle } from "@/lib/catalog-client";
import type { CatalogRegistration } from "@/supabase/functions/_shared/catalog-contract";
import { personalAverage } from "@/lib/personal-collection";
import { getSupabaseClient } from "@/lib/supabase-client";
import { usePersonalCollection, PersonalFeedback } from "./personal-collection";
import { Modal } from "./ui";
import { StarRow } from "./star-row";

// Ficha a pantalla completa: barra superior, fondo, identidad,
// estado de visionado, panel de puntuación, historia y barra inferior en móvil.
// Reseñas, comunidad, amigos, tráiler y cine quedan fuera de la entrega.
const TYPE_LABEL = { movie: "Película", series: "Serie", anime: "Anime" } as const;
const fmt = (value: number) => value.toFixed(1).replace(".", ",").replace(",0", "");
const BOOKMARK = "M6 4.8A2.8 2.8 0 0 1 8.8 2h6.4A2.8 2.8 0 0 1 18 4.8V21l-6-3.6L6 21z";
const HEART = "M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1-1.1a5.5 5.5 0 0 0-7.8 7.8l1 1L12 21l7.8-7.6 1-1a5.5 5.5 0 0 0 0-7.8z";
const EYE = <><path d="M2 12s3.5-6 10-6 10 6 10 6-3.5 6-10 6-10-6-10-6z" /><circle cx="12" cy="12" r="3" /></>;

function Synopsis({ text }: { text: string }) {
  const ref = useRef<HTMLParagraphElement>(null);
  const [expanded, setExpanded] = useState(false);
  const [clamped, setClamped] = useState(false);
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
      onClick={() => setExpanded(value => !value)}>{expanded ? "Mostrar menos" : "Leer más"}</button>}
  </>;
}

function Skeleton({ style }: { style?: React.CSSProperties }) {
  return <div className="astra-skeleton" style={{ borderRadius: 12, ...style }} />;
}

export function TitleDetail({ item, onClose }: { item: CatalogTitle; onClose: () => void }) {
  const { controller, state } = usePersonalCollection();
  const [registration, setRegistration] = useState<CatalogRegistration | null>(null);
  const [detail, setDetail] = useState<CatalogTitle | null>(null);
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
    if (client) void requestCatalog(client, { action: "detail", provider: item.provider, mediaType: item.mediaType, id: item.externalId, language: "es-ES" }, abort.signal)
      .then(result => { if (!abort.signal.aborted && result.data.action === "detail") { setDetail(result.data.item); setRegistration(result.data.registration ?? null); } })
      .catch(reason => { if (!abort.signal.aborted) setError(reason instanceof CatalogRequestError ? reason.message : "No pudimos abrir este título. Inténtalo de nuevo."); });
    return () => abort.abort();
  }, [item.provider, item.mediaType, item.externalId, attempt]);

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

  const title = detail ?? item;
  const loading = !detail && !error;
  const id = registration?.id ?? null;
  const ratings = id ? state.ratings.filter(row => row.title_id === id) : [];
  const average = personalAverage(ratings);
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
  const seasons = registration?.ratingMode === "season" ? registration.seasons : [];
  const meta = [title.year ?? "—", title.mediaType === "movie" && title.runtimeMinutes ? `${title.runtimeMinutes} min` : null,
    series && title.seasonCount ? `${title.seasonCount} ${title.seasonCount === 1 ? "temporada" : "temporadas"}` : null].filter(Boolean);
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

  const ratingPanels = <>
              <PersonalFeedback />
              {loading ? <section className="astra-rating-panel"><Skeleton style={{ height: 64 }} /></section>
                : !registration ? <section className="astra-rating-panel"><p className="astra-rating-hint">Las acciones personales aún no están disponibles para este título.</p></section>
                  : registration.ratingMode === "title" ? <section className="astra-rating-panel" aria-label="Tu valoración">
                    <div className="astra-rating-panel-head"><h2>Tu valoración</h2></div>
                    <div className="astra-detail-rating-card astra-rating-card">
                      <div className="astra-rating-number" data-testid="personal-average">{average == null ? "-" : fmt(average)}</div>
                      <div style={{ minWidth: 0, flex: 1 }}>
                        <StarRow value={average ?? 0} size={32} label="Nota: Mi puntuación" disabled={disabled} onPick={value => rate(null, value)} />
                        <div className="astra-rating-caption">{average == null ? "Toca la mitad izquierda de una estrella para media nota." : "Tu valoración · toca tu nota para quitarla"}</div>
                      </div>
                    </div>
                  </section> : <section className="astra-rating-panel" aria-label="Tu valoración">
                    <div className="astra-rating-panel-head"><h2>Tu valoración</h2></div>
                    <div className="astra-detail-rating-card astra-rating-card">
                      <div className="astra-rating-number" data-testid="personal-average">{average == null ? "-" : fmt(average)}</div>
                      <div style={{ minWidth: 0, flex: 1 }}>
                        <StarRow value={average ?? 0} size={32} />
                        <div className="astra-rating-caption">{average == null ? "Puntúa sus temporadas para ver tu media." : "Media de tus temporadas"}</div>
                      </div>
                    </div>
                    {title.provider === "anilist" && <p className="astra-rating-hint">Valoras esta entrega tal como aparece en AniList. Las continuaciones se encuentran como entradas separadas.</p>}
                    <div className="astra-detail-seasons">
                      {seasons.length ? seasons.map(season => {
                        const value = state.ratings.find(row => row.title_id === registration.id && row.season_id === season.id)?.score ?? 0;
                        const episodes = season.episodeCount == null ? null : `${season.episodeCount} episodios`;
                        return <div key={season.id} className="astra-season-row">
                          <div style={{ minWidth: 0 }}>
                            <div className="astra-season-name">{season.name}</div>
                            <div className="astra-season-meta">{[episodes, value ? `★ ${fmt(value)}` : null].filter(Boolean).join(" · ") || "Sin puntuar"}</div>
                          </div>
                          <StarRow value={value} size={24} label={`Nota: ${season.name}`} disabled={disabled} onPick={next => rate(season.id, next)} />
                        </div>;
                      }) : <p className="astra-rating-hint">Este proveedor todavía no tiene temporadas disponibles para puntuar.</p>}
                    </div>
                  </section>}
              {rated && <p className="astra-rating-hint">Los títulos puntuados salen de Por ver. Quitar una nota mantiene tus Favoritas y listas.</p>}
  </>;
  return <dialog ref={ref} className="astra-detail" aria-label={`Ficha de ${title.name}`}
    onCancel={event => {
      // Las hojas anidadas (listas, valoración) gestionan su propio Escape; aquí solo cierra la ficha.
      event.preventDefault(); if (event.target === event.currentTarget) onClose();
    }}
    onScroll={event => { const next = event.currentTarget.scrollTop > 150; if (next !== compact) setCompact(next); }}>
    <div className="astra-detail-topbar" data-compact={compact}>
      <div className="astra-detail-toolbar">
        <button type="button" className="astra-detail-back astra-detail-icon astra-pressable" title="Volver" aria-label="Volver" onClick={onClose}>
          <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M15 5l-7 7 7 7" /></svg>
        </button>
        <span className="astra-detail-topbar-title" aria-hidden={!compact}>{title.name}</span>
        <div className="astra-detail-toolbar-actions">
          {listButton ? <button type="button" className="astra-detail-icon astra-pressable" data-saved={inList || watchlist} disabled={!id}
            title="Tus listas" aria-label="Guardar en tus listas" aria-haspopup="dialog" onClick={() => setListsOpen(true)}>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><path d="M4 6h9M4 11h9M4 16h6M18 10v8M14 14h8" /></svg>
          </button> : <button type="button" className="astra-detail-icon astra-pressable" disabled={disabled || (rated && !watchlist)}
            title={watchlist ? "Quitar de Por ver" : "Añadir a Por ver"} aria-label={watchlist ? "Quitar de Por ver" : "Añadir a Por ver"}
            aria-pressed={watchlist} onClick={toggleWatchlist}>
            <svg width="18" height="18" viewBox="0 0 24 24" fill={watchlist ? "currentColor" : "none"} stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={BOOKMARK} /></svg>
          </button>}
          <button type="button" className="astra-detail-icon astra-pressable" disabled={disabled}
            title={favorite ? "Quitar de Favoritas" : "Añadir a Favoritas"} aria-label={favorite ? "Quitar de Favoritas" : "Añadir a Favoritas"}
            aria-pressed={favorite} onClick={toggleFavorite}>
            <svg width="19" height="19" viewBox="0 0 24 24" fill={favorite ? "currentColor" : "none"} stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={HEART} /></svg>
          </button>
        </div>
      </div>
    </div>
    <div className="astra-detail-backdrop">
      {/* eslint-disable @next/next/no-img-element */}
      {title.posterUrl && <img src={title.posterUrl} alt="" className="astra-detail-backdrop-fallback" />}
      {title.backdropUrl && <img src={title.backdropUrl} alt="" className="astra-detail-backdrop-image" fetchPriority="high" />}
      {/* eslint-enable @next/next/no-img-element */}
      <div className="astra-detail-shade" />
    </div>

    <div className="astra-detail-content">
      <div className="astra-detail-identity">
        <div className="astra-detail-poster">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {title.posterUrl ? <img src={title.posterUrl} alt={`Póster de ${title.name}`} className="astra-poster-img" />
            : <div className="astra-poster-fallback"><span>{title.name.slice(0, 2).toUpperCase()}</span></div>}
        </div>
        <div className="astra-detail-title">
          <span className="astra-eyebrow">{TYPE_LABEL[title.mediaType]}</span>
          <h1 tabIndex={-1}>{title.name}</h1>
          <p className="astra-detail-meta">{meta.join(" · ")}</p>
          {title.originalName && title.originalName !== title.name && <p className="astra-detail-byline">{title.originalName}</p>}
          {loading && <Skeleton style={{ height: 12, width: "58%", marginTop: 9 }} />}
        </div>
      </div>

      {error ? <div className="astra-detail-error" role="alert">
        <p>{error}</p>
        <button type="button" className="astra-pressable astra-detail-retry" onClick={() => { setError(""); setAttempt(value => value + 1); }}>Reintentar título</button>
      </div> : <>
        {series && <div className="astra-detail-actions">
          <div className="astra-detail-status" data-calendar={false}>
            <div className="astra-detail-segment" role="group" aria-label="Estado de visionado">
              <button type="button" className="astra-detail-action astra-pressable" aria-pressed={following} disabled={disabled} onClick={toggleFollowing}>
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{EYE}</svg>
                <span>Viendo</span>
              </button>
              <button type="button" className="astra-detail-action astra-pressable" aria-pressed={rated} disabled={!id} onClick={focusRating}>
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M20 6 9 17l-5-5" /></svg>
                <span>Visto</span>
              </button>
            </div>
          </div>
          <div className="astra-watchstate" data-state={watchState}>
            <div className="astra-watchstate-track" role="group" aria-label="Estado de visionado (móvil)">
              <span className="astra-watchstate-thumb" aria-hidden="true" />
              <button type="button" aria-pressed={following} disabled={disabled} onClick={toggleFollowing}>
                <svg className="astra-watchstate-eye" width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{EYE}</svg>
                Viendo
              </button>
              <button type="button" aria-pressed={rated} disabled={!id} onClick={focusRating}>
                <svg className="astra-watchstate-check" width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M20 6 9 17l-5-5" pathLength={1} /></svg>
                Visto
              </button>
            </div>
          </div>
          <p className="astra-watchstate-hint" data-on={following} aria-live="polite">
            {following ? "Los próximos estrenos salen en tu calendario." : "Marca Viendo para seguirla en tu calendario."}</p>
        </div>}

        <div className="astra-detail-columns">
          <div className="astra-detail-primary">
            <div className="astra-detail-ratings" ref={ratingRef}>
              {!rateOpen && ratingPanels}
            </div>

            <section className="astra-detail-story">
              <h2>La historia</h2>
              {loading && <div style={{ display: "flex", flexDirection: "column", gap: 8, marginTop: 22 }}>
                <Skeleton style={{ height: 14, width: "72%" }} /><Skeleton style={{ height: 14, width: "92%" }} /><Skeleton style={{ height: 14, width: "64%" }} />
              </div>}
              {!loading && <Synopsis key={title.overview || "empty"} text={title.overview || "Sin sinopsis disponible."} />}
              {title.genres.length > 0 && <ul className="astra-detail-genres" aria-label="Géneros">{title.genres.map(genre => <li key={genre}>{genre}</li>)}</ul>}
              <a className="astra-detail-source" href={title.sourceUrl} target="_blank" rel="noreferrer">Ver en {title.provider === "tmdb" ? "TMDB" : "AniList"} ↗</a>
            </section>
          </div>
        </div>
      </>}
    </div>

    <div className="astra-detail-mobilebar">
      <button type="button" className="astra-detail-mobilebar-rate astra-pressable" disabled={!id} aria-haspopup="dialog"
        aria-label={`Tu valoración: ${average == null ? "Sin puntuar" : `${fmt(average)} / 5`}`} onClick={focusRating}>
        <span className="astra-mobilebar-copy">
          <small>Tu valoración</small>
          {average != null ? <span className="astra-mobilebar-value"><StarRow value={average} size={14} /><b>{fmt(average)}</b></span>
            : <span className="astra-mobilebar-value"><b>Puntuar</b></span>}
        </span>
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m6 15 6-6 6 6" /></svg>
      </button>
      {listButton ? <button type="button" className="astra-detail-mobilebar-icon astra-pressable" data-on={inList || watchlist} disabled={!id}
        aria-label="Guardar en tus listas" aria-haspopup="dialog" onClick={() => setListsOpen(true)}>
        <svg width="21" height="21" viewBox="0 0 24 24" fill={inList || watchlist ? "currentColor" : "none"} stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={BOOKMARK} /></svg>
      </button> : <button type="button" className="astra-detail-mobilebar-icon astra-pressable" data-on={watchlist} aria-pressed={watchlist}
        disabled={disabled || (rated && !watchlist)} aria-label={watchlist ? "Quitar de Por ver" : "Añadir a Por ver"} onClick={toggleWatchlist}>
        <svg width="21" height="21" viewBox="0 0 24 24" fill={watchlist ? "currentColor" : "none"} stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={BOOKMARK} /></svg>
      </button>}
      <button type="button" className="astra-detail-mobilebar-icon astra-pressable" data-on={favorite} aria-pressed={favorite}
        disabled={disabled} aria-label={favorite ? "Quitar de Favoritas" : "Añadir a Favoritas"} onClick={toggleFavorite}>
        <svg width="21" height="21" viewBox="0 0 24 24" fill={favorite ? "currentColor" : "none"} stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={HEART} /></svg>
      </button>
    </div>

    {rateOpen && id && <Modal title={title.name} onClose={() => setRateOpen(false)}>
      <div className="astra-detail-ratings astra-rate-sheet">{ratingPanels}</div>
    </Modal>}
    {listsOpen && id && <Modal title={title.name} onClose={() => setListsOpen(false)}>
      <p className="astra-sheet-sub">Elige las listas que deben incluir este título.</p>
      <div className="astra-sheet-label">Tus listas</div>
      <div className="astra-sheet-rows" role="group" aria-label="Guardar en tus listas">
        <button type="button" className="astra-sheet-row" role="checkbox" aria-checked={watchlist} aria-label="Por ver"
          disabled={disabled || (rated && !watchlist)} onClick={toggleWatchlist}>
          <span className="astra-sheet-row-art astra-sheet-watchlist" aria-hidden="true">
            <svg width="19" height="19" viewBox="0 0 24 24" fill={watchlist ? "currentColor" : "none"} stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="M6.5 4.5A2.5 2.5 0 0 1 9 2h6a2.5 2.5 0 0 1 2.5 2.5V21L12 17.7 6.5 21z" /></svg>
          </span>
          <span className="astra-sheet-row-info"><strong>Por ver</strong><small>{state.states.filter(row => row.in_watchlist).length} títulos · Lista predeterminada</small></span>
          <span aria-hidden="true" className="astra-sheet-mark" data-selected={watchlist}>{watchlist ? "✓" : ""}</span>
        </button>
        {pickerLists.map(list => {
        const selected = state.items.some(row => row.list_id === list.id && row.title_id === id);
        const count = state.items.filter(row => row.list_id === list.id).length;
        const role = listRole(list);
        const access = role === "owner" ? "" : role === "editor" ? " · Edición" : " · Lectura";
        return <button key={list.id} type="button" className="astra-sheet-row" role="checkbox" aria-checked={selected} aria-label={list.name + access}
          disabled={disabled || role === "viewer"} onClick={() => void controller.listItem(id, list.id, !selected)}>
          <span className="astra-sheet-row-art" aria-hidden="true">{Array.from(list.name.trim())[0]?.toLocaleUpperCase()}</span>
          <span className="astra-sheet-row-info"><strong>{list.name}</strong><small>{count} {count === 1 ? "título" : "títulos"}{access}</small></span>
          <span aria-hidden="true" className="astra-sheet-mark" data-selected={selected}>{selected ? "✓" : ""}</span>
        </button>;
      })}
        {rated && !watchlist && <p className="astra-sheet-sub">Los títulos puntuados salen de Por ver.</p>}
      </div>
      <PersonalFeedback />
    </Modal>}
  </dialog>;
}
