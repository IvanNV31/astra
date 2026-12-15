"use client";

import { useEffect, useState } from "react";
import { peekCatalog, requestCatalog, type CatalogTitle } from "@/lib/catalog-client";
import type { CatalogEpisode, CatalogRegistration } from "@/supabase/functions/_shared/catalog-contract";
import { seasonAverage, titleAverage } from "@/lib/personal-collection";
import { getSupabaseClient } from "@/lib/supabase-client";
import { useT } from "./i18n";
import { usePersonalCollection } from "./personal-collection";
import { StarRow } from "./star-row";
import { Modal } from "./ui";

// AST-058 · Valoración como en el Astra original: tarjeta con la media, aviso del último
// episodio puntuado y temporadas con su lista de episodios desplegable y puntuable.
type Season = CatalogRegistration["seasons"][number];
type EpisodesState = { status: "loading" } | { status: "ready"; episodes: CatalogEpisode[] } | { status: "error" };
const episodeCache = new Map<string, Promise<CatalogEpisode[]>>();

export function loadEpisodes(title: CatalogTitle, season: Season, language: "es-ES" | "en-US"): Promise<CatalogEpisode[]> {
  // AniList no publica episodios por temporada: se numeran a partir del total de la entrega.
  if (title.provider !== "tmdb" || season.number == null) {
    const count = Math.min(season.episodeCount ?? title.episodeCount ?? 0, 2000);
    return Promise.resolve(Array.from({ length: count }, (_, index) => ({ number: index + 1, name: null, airDate: null, overview: null })));
  }
  const key = `${title.externalId}:${season.number}:${language}`;
  let promise = episodeCache.get(key);
  if (!promise) {
    const client = getSupabaseClient();
    promise = client ? requestCatalog(client, { action: "season", provider: "tmdb", mediaType: "series", id: title.externalId, season: season.number, language })
      .then(result => result.data.action === "season" ? result.data.episodes : []) : Promise.reject(new Error("unavailable"));
    promise.catch(() => episodeCache.delete(key));
    episodeCache.set(key, promise);
  }
  return promise;
}

/** Episodios ya guardados en el dispositivo, para abrir la temporada sin esqueleto. */
export function knownEpisodes(title: CatalogTitle, season: Season, language: "es-ES" | "en-US"): CatalogEpisode[] | null {
  if (title.provider !== "tmdb" || season.number == null) return null;
  const value = peekCatalog({ action: "season", provider: "tmdb", mediaType: "series", id: title.externalId, season: season.number, language });
  return value?.data.action === "season" ? value.data.episodes : null;
}

const todayIso = () => { const now = new Date(); return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`; };
export const daysUntil = (iso: string) => Math.round((Date.parse(`${iso}T00:00:00`) - Date.parse(`${todayIso()}T00:00:00`)) / 86400000);

export function RatingCard({ value, caption, label, disabled, onPick }: { value: number | null; caption: string; label?: string; disabled?: boolean; onPick?: (value: number) => void }) {
  const { locale } = useT();
  return <div className="astra-detail-rating-card astra-rating-card">
    <div className="astra-rating-number" data-testid="personal-average">{value == null ? "-" : value.toLocaleString(locale, { minimumFractionDigits: 1, maximumFractionDigits: 1 })}</div>
    <div style={{ minWidth: 0, flex: 1 }}>
      <StarRow value={value ?? 0} size={32} label={label} disabled={disabled} onPick={onPick} />
      <div className="astra-rating-caption">{caption}</div>
    </div>
  </div>;
}

export function SeriesRatingsPanel({ title, registration, disabled }: { title: CatalogTitle; registration: CatalogRegistration; disabled: boolean }) {
  const { controller, state } = usePersonalCollection();
  const { t, locale, catalogLanguage } = useT();
  const [expanded, setExpanded] = useState<string | null>(null);
  const [episodes, setEpisodes] = useState<Record<string, EpisodesState>>({});
  const [retry, setRetry] = useState(0);
  const [info, setInfo] = useState<{ season: Season; episode: CatalogEpisode } | null>(null);
  const id = registration.id;
  const seasons = registration.seasons;
  const average = titleAverage(state, id);
  const ownEpisodes = state.episodes.filter(row => row.title_id === id);
  const latest = [...ownEpisodes].sort((a, b) => b.updated_at.localeCompare(a.updated_at))[0] ?? null;
  const latestSeason = latest ? seasons.find(season => season.id === latest.season_id) : null;
  const fmt = (value: number) => value.toLocaleString(locale, { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  const dateFormat = new Intl.DateTimeFormat(locale, { day: "numeric", month: "short", year: "numeric" });

  const openSeason = expanded ? seasons.find(season => season.id === expanded) ?? null : null;
  useEffect(() => {
    if (!openSeason) return;
    let active = true;
    loadEpisodes(title, openSeason, catalogLanguage)
      .then(list => { if (active) setEpisodes(previous => ({ ...previous, [openSeason.id]: { status: "ready", episodes: list } })); })
      .catch(() => { if (active) setEpisodes(previous => ({ ...previous, [openSeason.id]: { status: "error" } })); });
    return () => { active = false; };
  }, [openSeason, title, catalogLanguage, retry]);

  const seasonName = (season: Season) => season.number != null ? t("Temporada {number}", { number: season.number }) : season.name;
  const rateSeason = (season: Season, value: number) => {
    const saved = state.ratings.find(row => row.title_id === id && row.season_id === season.id)?.score ?? null;
    controller.rate(id, season.id, saved === value ? null : value);
  };
  const rateEpisode = (season: Season, number: number, value: number) => {
    const saved = ownEpisodes.find(row => row.season_id === season.id && row.episode_number === number)?.score ?? null;
    controller.rateEpisode(id, season.id, number, saved === value ? null : value);
  };

  return <>
    <section className="astra-rating-panel" aria-label={t("Tu valoración")}>
      <div className="astra-rating-panel-head"><h2>{t("Tu valoración")}</h2></div>
      <RatingCard value={average} caption={t(average == null ? "Puntúa temporadas o episodios para ver tu media." : "Media de tus temporadas")} />
      {title.provider === "anilist" && <p className="astra-rating-hint">{t("Valoras esta entrega tal como aparece en AniList. Las continuaciones se encuentran como entradas separadas.")}</p>}
    </section>
    <section className="astra-rating-panel astra-seasons-panel" aria-label={t("Temporadas")}>
      <div className="astra-sheet-label">{t(title.provider === "anilist" ? "Episodios" : "Temporadas")}</div>
      {latest && latestSeason && <div className="astra-latest-episode">
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M8 2v4M16 2v4M3 10h18" /><rect x="3" y="4" width="18" height="18" rx="3" /></svg>
        <span className="astra-latest-episode-text"><span>{t("Último episodio puntuado")}</span>
          <strong>{latestSeason.number != null ? `T${latestSeason.number} · E${latest.episode_number}` : `E${latest.episode_number}`}</strong></span>
        <b>★ {fmt(latest.score)}</b>
      </div>}
      <div className="astra-detail-seasons">
        {seasons.length ? seasons.map(season => {
          const ratedEpisodes = ownEpisodes.filter(row => row.season_id === season.id);
          const value = seasonAverage(state, id, season.id);
          const loaded = episodes[season.id];
          const count = loaded?.status === "ready" ? loaded.episodes.length || season.episodeCount : season.episodeCount;
          const summary = count != null ? `${ratedEpisodes.length ? `${ratedEpisodes.length}/` : ""}${t(count === 1 ? "{count} episodio" : "{count} episodios", { count })}` : null;
          const meta = [summary, value != null ? `★ ${fmt(value)}${ratedEpisodes.length ? ` ${t("(media)")}` : ""}` : null].filter(Boolean).join(" · ");
          const open = expanded === season.id;
          return <div key={season.id} className="astra-season-card">
            <div className="astra-season-row">
              <div style={{ minWidth: 0 }}>
                <div className="astra-season-name">{seasonName(season)}</div>
                <div className="astra-season-meta">{meta || t("Sin puntuar")}</div>
              </div>
              <StarRow value={value ?? 0} size={24} label={t("Nota: {name}", { name: seasonName(season) })} disabled={disabled}
                onPick={ratedEpisodes.length ? undefined : next => rateSeason(season, next)} />
            </div>
            <button type="button" className="astra-episode-toggle astra-pressable" aria-expanded={open} onClick={() => {
              if (!open && episodes[season.id]?.status !== "ready") {
                const known = knownEpisodes(title, season, catalogLanguage);
                if (known) setEpisodes(previous => ({ ...previous, [season.id]: { status: "ready", episodes: known } }));
              }
              setExpanded(open ? null : season.id);
            }}>
              <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6" /></svg>
              {t(open ? "Ocultar episodios" : "Mostrar episodios")}
            </button>
            {open && <div className="astra-detail-episodes" data-scrollable={loaded?.status === "ready" && loaded.episodes.length > 6}>
              {(!loaded || loaded.status === "loading") && <div role="status" aria-label={t("Cargando episodios")}>
                <div className="astra-skeleton" style={{ height: 58, borderRadius: 14, marginTop: 8 }} />
                <div className="astra-skeleton" style={{ height: 58, borderRadius: 14, marginTop: 8 }} />
              </div>}
              {loaded?.status === "error" && <p className="astra-rating-hint">{t("No pudimos cargar los episodios.")}{" "}
                <button type="button" className="astra-text-button" onClick={() => { setEpisodes(previous => ({ ...previous, [season.id]: { status: "loading" } })); setRetry(value => value + 1); }}>{t("Reintentar")}</button></p>}
              {loaded?.status === "ready" && !loaded.episodes.length && <p className="astra-rating-hint">{t("El proveedor aún no publica episodios de esta temporada.")}</p>}
              {loaded?.status === "ready" && loaded.episodes.map(episode => {
                const score = ratedEpisodes.find(row => row.episode_number === episode.number)?.score ?? 0;
                const future = !!episode.airDate && daysUntil(episode.airDate) > 0;
                const days = episode.airDate ? daysUntil(episode.airDate) : 0;
                const label = episode.name || t("Episodio {number}", { number: episode.number });
                return <div key={episode.number} className="astra-episode-row" data-future={future || undefined}>
                  <button type="button" className="astra-episode-info-trigger" aria-label={t("Información de {name}", { name: `E${episode.number} · ${label}` })} onClick={() => setInfo({ season, episode })}>
                    <span className="astra-episode-number">E{episode.number}</span>
                    <span className="astra-episode-copy"><strong>{label}</strong>
                      <small>{episode.airDate ? dateFormat.format(new Date(`${episode.airDate}T00:00:00`)) : t("Sin fecha")}{(episode.overview || episode.airDate) && <span className="astra-episode-info" aria-hidden="true">i</span>}</small></span>
                  </button>
                  {future ? <span className="astra-episode-when">{days === 1 ? t("Mañana") : t("En {count} días", { count: days })}</span>
                    : <StarRow value={score} size={18} label={t("Nota: {name}", { name: `${seasonName(season)} · E${episode.number}` })} disabled={disabled}
                      onPick={next => rateEpisode(season, episode.number, next)} />}
                </div>;
              })}
            </div>}
          </div>;
        }) : <p className="astra-rating-hint">{t("Este proveedor todavía no tiene temporadas disponibles para puntuar.")}</p>}
      </div>
      {ownEpisodes.length > 0 && <p className="astra-rating-hint">{t("Con episodios puntuados, la nota de la temporada es su media.")}</p>}
    </section>
    {info && <Modal title={`${info.season.number != null ? `T${info.season.number} · ` : ""}E${info.episode.number}`} onClose={() => setInfo(null)}>
      <div className="astra-episode-sheet">
        <h3>{info.episode.name || t("Episodio {number}", { number: info.episode.number })}</h3>
        <p className="astra-sheet-sub">{info.episode.airDate ? new Intl.DateTimeFormat(locale, { dateStyle: "full" }).format(new Date(`${info.episode.airDate}T00:00:00`)) : t("Sin fecha")}</p>
        <p>{info.episode.overview || t("Sin sinopsis disponible.")}</p>
      </div>
    </Modal>}
  </>;
}
