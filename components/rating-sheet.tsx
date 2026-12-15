"use client";

import { useEffect, useRef, useState } from "react";
import type { CatalogTitle } from "@/lib/catalog-client";
import type { CatalogEpisode, CatalogRegistration } from "@/supabase/functions/_shared/catalog-contract";
import { seasonAverage, titleAverage } from "@/lib/personal-collection";
import { useT } from "./i18n";
import { PersonalFeedback, usePersonalCollection } from "./personal-collection";
import { StarRow } from "./star-row";
import { daysUntil, knownEpisodes, loadEpisodes } from "./series-ratings";

// Hoja «Tu valoración» del Astra original (solo móvil): nota grande de la película, o la cascada
// serie → temporada → episodio con chips de temporada y episodios que se despliegan para puntuar.
type Season = CatalogRegistration["seasons"][number];
type EpisodesState = { status: "loading" } | { status: "ready"; episodes: CatalogEpisode[] } | { status: "error" };

const LockGlyph = () => <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" aria-hidden="true">
  <rect x="5" y="11" width="14" height="9" rx="2" /><path d="M8 11V8a4 4 0 0 1 8 0v3" /></svg>;

export function RatingSheet({ title, registration, disabled, onClose }: {
  title: CatalogTitle; registration: CatalogRegistration; disabled: boolean; onClose: () => void;
}) {
  const { controller, state } = usePersonalCollection();
  const { t, locale, catalogLanguage } = useT();
  const ref = useRef<HTMLDialogElement>(null);
  const id = registration.id;
  const seasons = registration.seasons;
  const ownEpisodes = state.episodes.filter(row => row.title_id === id);
  const latest = [...ownEpisodes].sort((a, b) => b.updated_at.localeCompare(a.updated_at))[0] ?? null;
  const [seasonId, setSeasonId] = useState<string | null>(() => {
    const ratedSeason = latest?.season_id ?? [...state.ratings].filter(row => row.title_id === id && row.season_id)
      .sort((a, b) => b.updated_at.localeCompare(a.updated_at))[0]?.season_id;
    return seasons.find(season => season.id === ratedSeason)?.id ?? seasons[0]?.id ?? null;
  });
  const season = seasons.find(item => item.id === seasonId) ?? null;
  const [episodes, setEpisodes] = useState<Record<string, EpisodesState>>(() => {
    const known = season ? knownEpisodes(title, season, catalogLanguage) : null;
    return season && known ? { [season.id]: { status: "ready", episodes: known } } : {};
  });
  const [retry, setRetry] = useState(0);
  const [openEpisode, setOpenEpisode] = useState<number | null>(null);
  const fmt = (value: number | null) => value == null ? "-" : value.toLocaleString(locale, { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  const dateFormat = new Intl.DateTimeFormat(locale, { day: "numeric", month: "short", year: "numeric" });

  useEffect(() => {
    const dialog = ref.current;
    const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    if (dialog && !dialog.open) dialog.showModal();
    dialog?.querySelector<HTMLElement>("h2")?.focus({ preventScroll: true });
    return () => {
      dialog?.close();
      queueMicrotask(() => { if (opener?.isConnected) opener.focus({ preventScroll: true }); });
    };
  }, []);

  const series = registration.ratingMode !== "title";
  useEffect(() => {
    if (!series || !season) return;
    let active = true;
    loadEpisodes(title, season, catalogLanguage)
      .then(list => { if (active) setEpisodes(previous => ({ ...previous, [season.id]: { status: "ready", episodes: list } })); })
      .catch(() => { if (active) setEpisodes(previous => ({ ...previous, [season.id]: { status: "error" } })); });
    return () => { active = false; };
  }, [series, season, title, catalogLanguage, retry]);

  const toggle = (seasonKey: string | null, value: number) => {
    const saved = state.ratings.find(row => row.title_id === id && row.season_id === seasonKey)?.score ?? null;
    void controller.rate(id, seasonKey, saved === value ? null : value);
  };
  const rateEpisode = (seasonKey: string, number: number, value: number) => {
    const saved = ownEpisodes.find(row => row.season_id === seasonKey && row.episode_number === number)?.score ?? null;
    void controller.rateEpisode(id, seasonKey, number, saved === value ? null : value);
  };
  const seasonName = (item: Season) => item.number != null ? t("Temporada {number}", { number: item.number }) : item.name;
  const chipName = (item: Season) => seasons.length > 3 && item.number != null ? `T${item.number}` : seasonName(item);

  const average = titleAverage(state, id);
  const singleSeason = seasons.length <= 1;
  const ratedEpisodes = season ? ownEpisodes.filter(row => row.season_id === season.id) : [];
  const seasonValue = season ? seasonAverage(state, id, season.id) : null;
  const loaded = season ? episodes[season.id] : undefined;
  const list = loaded?.status === "ready" ? loaded.episodes : [];
  // La nota de la serie es la media de sus temporadas. Con una sola temporada, puntuar la serie
  // es puntuar esa temporada, salvo que ya tenga episodios puntuados.
  const seriesLocked = singleSeason ? ratedEpisodes.length > 0 || !season : true;
  const seriesHint = singleSeason
    ? t(ratedEpisodes.length ? "Media de tus episodios" : "Puntúa la serie entera, o abajo episodio por episodio.")
    : t(average != null ? "Media de tus temporadas" : "Puntúa abajo temporada por temporada.");

  return <dialog ref={ref} className="astra-rs astra-rs-dialog" aria-labelledby="astra-rs-title"
    onCancel={event => { event.preventDefault(); event.stopPropagation(); onClose(); }}
    onClick={event => { if (event.target === event.currentTarget) onClose(); }}>
    <span className="astra-rs-grabber" aria-hidden="true" />
    <header className="astra-rs-head">
      <div>
        <p className="astra-rs-kicker">{t("Tu valoración")}</p>
        <h2 id="astra-rs-title" tabIndex={-1}>{title.name}</h2>
      </div>
      <button type="button" className="astra-rs-close" aria-label={t("Cerrar")} onClick={onClose}>
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18" /></svg>
      </button>
    </header>
    <PersonalFeedback />

    {!series ? <div className="astra-rs-movie">
      <div className="astra-rs-big">
        <StarRow value={average ?? 0} size={42} label={t("Nota: Mi puntuación")} disabled={disabled} onPick={value => toggle(null, value)} />
        <span className="astra-rs-value"><strong data-testid="personal-average">{fmt(average)}</strong>/5</span>
      </div>
      <p className="astra-rs-hint">{t(average == null ? "Toca la mitad izquierda de una estrella para media nota." : "Tu valoración · toca tu nota para quitarla")}</p>
    </div> : <div className="astra-rs-series">
      <div className="astra-rs-level" data-locked={seriesLocked && average != null}>
        <div className="astra-rs-level-top">
          <span><strong>{t("Nota de la serie")}</strong><small>{seriesHint}</small></span>
          {seriesLocked && average != null && <em><LockGlyph />{t("Media")}</em>}
        </div>
        <div className="astra-rs-level-stars">
          <StarRow value={average ?? 0} size={36} disabled={disabled}
            label={singleSeason && season ? t("Nota: {name}", { name: seasonName(season) }) : t("Nota de la serie")}
            onPick={seriesLocked || !season ? undefined : value => toggle(season.id, value)} />
          <strong data-testid="personal-average">{fmt(average)}</strong>
        </div>
      </div>

      {title.provider === "anilist" && <p className="astra-rs-hint">{t("Valoras esta entrega tal como aparece en AniList. Las continuaciones se encuentran como entradas separadas.")}</p>}

      {!singleSeason && <>
        <div className="astra-rs-chips" role="group" aria-label={t("Temporadas")}>
          {seasons.map(item => <button key={item.id} type="button" aria-pressed={item.id === seasonId}
            onClick={() => {
              if (!episodes[item.id] || episodes[item.id].status !== "ready") {
                const known = knownEpisodes(title, item, catalogLanguage);
                if (known) setEpisodes(previous => ({ ...previous, [item.id]: { status: "ready", episodes: known } }));
              }
              setSeasonId(item.id); setOpenEpisode(null);
            }}>{chipName(item)}</button>)}
        </div>
        {season && <div className="astra-rs-level" data-locked={ratedEpisodes.length > 0}>
          <div className="astra-rs-level-top">
            <span><strong>{seasonName(season)}</strong>
              <small>{ratedEpisodes.length ? `${t("Media de tus episodios")} · ${ratedEpisodes.length}${list.length ? `/${list.length}` : ""}`
                : (list.length || season.episodeCount) ? t((list.length || season.episodeCount) === 1 ? "{count} episodio" : "{count} episodios", { count: list.length || season.episodeCount! })
                  : t("Sin puntuar")}</small></span>
            {ratedEpisodes.length > 0 && <em><LockGlyph />{t("Media")}</em>}
          </div>
          <div className="astra-rs-level-stars">
            <StarRow value={seasonValue ?? 0} size={34} label={t("Nota: {name}", { name: seasonName(season) })} disabled={disabled}
              onPick={ratedEpisodes.length ? undefined : value => toggle(season.id, value)} />
            <strong>{fmt(seasonValue)}</strong>
          </div>
        </div>}
      </>}

      {season ? <>
        <h3 className="astra-rs-subhead">{t("Episodios")}</h3>
        {(!loaded || loaded.status === "loading") && <div role="status" aria-label={t("Cargando episodios")}>
          <div className="astra-skeleton" style={{ height: 58, borderRadius: 14, marginTop: 6 }} />
          <div className="astra-skeleton" style={{ height: 58, borderRadius: 14, marginTop: 6 }} />
        </div>}
        {loaded?.status === "error" && <p className="astra-rs-hint">{t("No pudimos cargar los episodios.")}{" "}
          <button type="button" className="astra-rs-link" onClick={() => { setEpisodes(previous => ({ ...previous, [season.id]: { status: "loading" } })); setRetry(value => value + 1); }}>{t("Reintentar")}</button></p>}
        {loaded?.status === "ready" && !list.length && <p className="astra-rs-hint">{t("El proveedor aún no publica episodios de esta temporada.")}</p>}
        <ul className="astra-rs-episodes">
          {list.map((episode, index) => {
            const n = episode.number;
            const value = ratedEpisodes.find(row => row.episode_number === n)?.score ?? 0;
            const days = episode.airDate ? daysUntil(episode.airDate) : 0;
            const future = days > 0;
            const open = openEpisode === n && !future;
            const next = list[index + 1];
            const nextAired = !!next && !(next.airDate && daysUntil(next.airDate) > 0);
            const label = `E${n}`;
            return <li key={n} data-future={future} data-open={open}>
              <div className="astra-rs-ep">
                <span className="astra-rs-ep-num">{label}</span>
                <span className="astra-rs-ep-copy"><strong>{episode.name || t("Episodio {number}", { number: n })}</strong>
                  <small>{episode.airDate ? dateFormat.format(new Date(`${episode.airDate}T00:00:00`)) : t("Sin fecha")}</small></span>
                {future ? <span className="astra-rs-ep-soon">{days === 1 ? t("Mañana") : t("En {count} días", { count: days })}</span>
                  : <button type="button" className="astra-rs-ep-score" data-rated={value > 0} aria-expanded={open}
                    aria-label={`${t("Puntuar")} ${label}${value > 0 ? ` · ${fmt(value)} / 5` : ""}`}
                    onClick={() => setOpenEpisode(open ? null : n)}>{open ? t("Hecho") : value > 0 ? `★ ${fmt(value)}` : t("Puntuar")}</button>}
              </div>
              {open && <div className="astra-rs-ep-panel">
                {episode.overview?.trim() && <p>{episode.overview}</p>}
                <div className="astra-rs-ep-stars">
                  <StarRow value={value} size={36} label={t("Nota: {name}", { name: `${seasonName(season)} · ${label}` })} disabled={disabled}
                    onPick={score => rateEpisode(season.id, n, score)} />
                  <strong>{value > 0 ? fmt(value) : "—"}</strong>
                </div>
                {nextAired && <button type="button" className="astra-rs-next" onClick={() => setOpenEpisode(next.number)}>
                  {t("Siguiente episodio")} · E{next.number}
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6" /></svg>
                </button>}
              </div>}
            </li>;
          })}
        </ul>
      </> : <p className="astra-rs-hint">{t("Este proveedor todavía no tiene temporadas disponibles para puntuar.")}</p>}
    </div>}

    <footer className="astra-rs-actions">
      <button type="button" className="astra-rs-primary" onClick={onClose}>{t("Hecho")}</button>
    </footer>
  </dialog>;
}
