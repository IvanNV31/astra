"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import { titleAverage, selectPersonalTitles, type PersonalSnapshot, type PersonalTitle } from "@/lib/personal-collection";
import { EmptyState, LoadingState, PosterFill } from "./ui";
import { useT } from "./i18n";
import { usePrefetchDetail } from "./title-detail";

// Inicio: saludo, último título puntuado, accesos y la colección en pósters.
const TYPE_LABEL = { movie: "Película", series: "Serie", anime: "Anime" } as const;
const TYPE_FILTERS: [string, string][] = [["all", "Todas"], ["movie", "Películas"], ["series", "Series"], ["anime", "Animes"]];
export const SORT_LABELS: Record<string, string> = { recent: "Puntuadas recientes", rating: "Nota: alta → baja", title: "Alfabético", year: "Año de estreno" };

const desktopQuery = "(min-width: 1024px)";
function subscribeDesktop(notify: () => void) {
  const media = window.matchMedia(desktopQuery);
  media.addEventListener("change", notify);
  return () => media.removeEventListener("change", notify);
}
export function useDesktopRail() {
  return useSyncExternalStore(subscribeDesktop, () => window.matchMedia(desktopQuery).matches, () => false);
}

const score = (state: PersonalSnapshot, id: string) => titleAverage(state, id);
const fmt = (value: number | null) => value == null ? "—" : value.toFixed(1).replace(".", ",").replace(",0", "");

function greeting(now: Date) {
  const hour = now.getHours();
  return hour < 12 ? "Buenos días" : hour < 19 ? "Buenas tardes" : "Buenas noches";
}

export function HomeDashboard({ state, name, rated, favorites, sort, onSort, kind, onKind, onOpen, onSearch, onDiscover }: {
  state: PersonalSnapshot; name: string; rated: Set<string>; favorites: Set<string>;
  sort: string; onSort: (sort: string) => void; kind: string; onKind: (kind: string) => void;
  onOpen: (title: PersonalTitle) => void; onSearch: () => void; onDiscover: () => void;
}) {
  const desktopRail = useDesktopRail();
  const { t } = useT();
  const prefetch = usePrefetchDetail();
  const [hello] = useState(() => greeting(new Date()));
  const firstName = name.trim().split(/\s+/)[0];
  const ready = state.status === "ready";
  const titles = selectPersonalTitles(state, rated, "", kind, sort);
  const byRecent = selectPersonalTitles(state, rated, "", "all", "recent");
  const byRating = selectPersonalTitles(state, rated, "", "all", "rating");
  const latest = byRecent[0] ?? null;
  const counts = byRecent.reduce<Record<string, number>>((total, title) => ({ ...total, [title.mediaType]: (total[title.mediaType] ?? 0) + 1 }), {});
  const topType = Object.entries(counts).sort((a, b) => b[1] - a[1])[0]?.[0] as keyof typeof TYPE_LABEL | undefined;

  return <>
    <div className="astra-home-dashboard">
      <section className="astra-dashboard-hero" aria-labelledby="dashboard-heading">
        <span className="astra-eyebrow">{t("Tu colección")}</span>
        <h1 id="dashboard-heading" tabIndex={-1}>{t(hello)}{firstName ? `, ${firstName}` : ""}</h1>
        <p>{rated.size ? t("{count} títulos en tu universo", { count: rated.size }) : t("Ve a Descubrir para empezar.")}</p>
      </section>

      <button type="button" className="astra-home-search" onClick={onSearch}>
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></svg>
        <span>{t("¿Qué viste hoy? Búscalo y puntúa")}</span>
      </button>

      {latest && <section className="astra-dashboard-section astra-home-latest" aria-labelledby="dashboard-latest">
        <button type="button" className="astra-dashboard-latest" aria-labelledby="dashboard-latest dashboard-latest-title" onClick={() => onOpen(latest)} {...prefetch(latest)}>
          <span className="astra-dashboard-latest-poster" aria-hidden="true"><PosterFill url={latest.posterUrl} title={latest.name} size="w185" /></span>
          <span className="astra-latest-copy"><span className="astra-eyebrow" id="dashboard-latest">{t("Lo último que puntuaste")}</span>
            <strong id="dashboard-latest-title">{latest.name}</strong><small>{latest.year ?? "—"}</small>
          </span>
          <b><span aria-hidden="true">★</span> {fmt(score(state, latest.id))}</b>
        </button>
      </section>}

      {rated.size > 0 && <section className="astra-dashboard-section astra-home-radar" aria-labelledby="dashboard-radar">
        <div className="astra-dashboard-section-heading"><h2 id="dashboard-radar">{t("Tu radar")}</h2><span>{t("Solo tú lo ves")}</span></div>
        <div className="astra-dashboard-radar">
          <div className="astra-radar-total"><strong>{rated.size}</strong><span>{t("Puntuadas")}</span></div>
          <div><span>{t("Tipo top")}</span><strong>{topType ? t(TYPE_LABEL[topType]) : "—"}</strong></div>
          <div><span>{t("Mejor puntuada")}</span><strong>{byRating[0]?.name ?? "—"}</strong></div>
        </div>
      </section>}

      <section className="astra-dashboard-discover">
        <div>
          <h2>{t("¿Sin plan para hoy?")}</h2>
          <p>{t("Explora películas, series y anime y encuentra tu próxima historia.")}</p>
          <button type="button" onClick={onDiscover}>{t("Buscar qué ver")} <span aria-hidden="true">↗</span></button>
        </div>
        <span className="astra-tonight-orbit" aria-hidden="true"><span>✦</span></span>
      </section>
    </div>

    <div className="astra-dashboard-collection-heading">
      <h2>{t("Tu colección")}</h2><span>{rated.size}</span>
      {!desktopRail && ready && <SortButton sort={sort} onSort={onSort} />}
    </div>
    {desktopRail && ready && <label className="astra-dashboard-sort">
      <span>{t("Ordenar por")}</span>
      <select aria-label={t("Ordenar títulos")} value={sort} onChange={event => onSort(event.target.value)} className="astra-select">
        {Object.entries(SORT_LABELS).map(([value, label]) => <option key={value} value={value}>{t(label)}</option>)}
      </select>
    </label>}

    {ready && <section className="astra-filter-chips astra-chip-section">
      <div>
        <div className="astra-filter-title">{t("Tipo")}</div>
        <div className="astra-filter-chip-row" role="group" aria-label={t("Filtrar por tipo")}>
          {TYPE_FILTERS.map(([value, label]) => <button key={value} type="button" aria-pressed={kind === value}
            className="astra-pressable astra-filter-chip" onClick={() => onKind(value)}>{t(label)}</button>)}
        </div>
      </div>
    </section>}

    {state.status === "loading" && <LoadingState label={t("Cargando tu colección…")} cards={6} />}
    {ready && (titles.length ? <section className="astra-dashboard-grid" aria-label={t("Tu colección")}>
      {titles.map((title, index) => {
        const featured = index % 6 === 0;
        const rating = fmt(score(state, title.id));
        return <button key={title.id} type="button" onClick={() => onOpen(title)} {...prefetch(title)}
          className={`astra-dashboard-poster${featured ? " is-featured" : ""}${Math.floor(index / 6) % 2 ? " is-right" : ""}`}
          style={{ animationDelay: `${Math.min(index, 8) * 35}ms` }}
          aria-label={t("Ver ficha de {name}. {type}. {rating}/5.", { name: title.name, type: t(TYPE_LABEL[title.mediaType]), rating })}>
          <span aria-hidden="true"><PosterFill url={title.posterUrl} title={title.name} eager={index < 2} /></span>
          <span className="astra-dashboard-poster-rating" aria-hidden="true"><span>★</span> {rating}</span>
          {favorites.has(title.id) && <span className="astra-dashboard-poster-favorite" aria-hidden="true">♥</span>}
          <span className="astra-dashboard-poster-copy">
            {featured && <small>{(title.year ?? "—") + " · " + t(TYPE_LABEL[title.mediaType])}</small>}
            <strong>{title.name}</strong>
          </span>
        </button>;
      })}
    </section> : <EmptyState title={t(kind !== "all" ? "No encontramos ese título" : "Aún no has puntuado nada")} text={t("Ve a Descubrir para empezar.")} />)}
  </>;
}

function SortButton({ sort, onSort }: { sort: string; onSort: (sort: string) => void }) {
  const [open, setOpen] = useState(false);
  const { t } = useT();
  const trigger = useRef<HTMLButtonElement>(null);
  const wasOpen = useRef(false);
  useEffect(() => {
    if (wasOpen.current && !open) trigger.current?.focus();
    wasOpen.current = open;
  }, [open]);
  return <>
    <button ref={trigger} type="button" className="astra-dashboard-sort astra-sort-button" aria-haspopup="dialog"
      aria-label={`${t("Ordenar por")}: ${t(SORT_LABELS[sort] ?? SORT_LABELS.recent)}`} onClick={() => setOpen(true)}>
      <span className="astra-sort-current" aria-hidden="true">
        <span className="astra-sort-label">{t(SORT_LABELS[sort] ?? SORT_LABELS.recent)}</span>
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round"><path d="M7 4v16M4 17l3 3 3-3M17 20V4M14 7l3-3 3 3" /></svg>
      </span>
    </button>
    {open && createPortal(<div className="astra-rs-scrim" role="presentation" onClick={() => setOpen(false)}>
      <section className="astra-rs astra-sort-sheet" role="dialog" aria-modal="true" aria-labelledby="astra-sort-sheet-title"
        onClick={event => event.stopPropagation()} onKeyDown={event => { if (event.key === "Escape") setOpen(false); }}>
        <span className="astra-rs-grabber" aria-hidden="true" />
        <h2 id="astra-sort-sheet-title" className="astra-sort-sheet-title">{t("Ordenar por")}</h2>
        {Object.entries(SORT_LABELS).map(([value, label]) => <button key={value} type="button" className="astra-sort-option"
          aria-pressed={sort === value} autoFocus={sort === value} onClick={() => { onSort(value); setOpen(false); }}>
          <span>{t(label)}</span>
          {sort === value && <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m5 12.5 4.5 4.5L19 7.5" /></svg>}
        </button>)}
      </section>
    </div>, document.body)}
  </>;
}
