"use client";

import type { PersonalTitle } from "@/lib/personal-collection";
import { EmptyState, PosterFill } from "./ui";
import { StarRow } from "./star-row";
import { useT } from "./i18n";

// Pantallas Favoritas, Por ver y Viendo: cabecera con «Volver» y la cuadrícula .astra-card.
const TYPE_LABEL = { movie: "Película", series: "Serie", anime: "Anime" } as const;
const SCREENS = {
  favoritas: { title: "Favoritas", sub: "Los títulos que marcaste con el corazón.", empty: "Sin favoritas", emptySub: "Marca títulos con el corazón ♥." },
  "por-ver": { title: "Por ver", sub: "Títulos que quieres ver más adelante.", empty: "Tu lista está vacía", emptySub: "Ve a Descubrir para empezar." },
  viendo: { title: "Viendo ahora", sub: "Títulos que empezaste y quieres seguir avanzando.", empty: "No tienes nada en progreso", emptySub: "Sigue una serie o anime desde su ficha." },
} as const;
export type CardScreen = keyof typeof SCREENS;
const TYPE_FILTERS = [["all", "Todas"], ["movie", "Películas"], ["series", "Series"], ["anime", "Animes"]] as const;
const fmt = (value: number) => value.toFixed(1).replace(".", ",").replace(",0", "");

export function TitleCardScreen({ screen, titles, filtered, kind, onKind, onReset, score, favorites, watchlist, following, disabled, onBack, onOpen, onFavorite, onRemove, onCalendar }: {
  screen: CardScreen; titles: PersonalTitle[]; filtered: boolean; kind: string; onKind(kind: string): void; onReset(): void; score: (id: string) => number | null;
  favorites: Set<string>; watchlist: Set<string>; following: Set<string>; disabled: boolean;
  onBack(): void; onOpen(title: PersonalTitle): void; onFavorite(title: PersonalTitle): void; onRemove(title: PersonalTitle): void; onCalendar(): void;
}) {
  const copy = SCREENS[screen];
  const { t } = useT();
  return <section aria-label={t(copy.title)}>
    <div className="astra-screen-head">
      <div>
        <button type="button" onClick={onBack} className="astra-pressable astra-back-pill">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M15 5l-7 7 7 7" /></svg>
          {t("Volver")}
        </button>
        <h1 className="astra-screen-title" tabIndex={-1}>{t(copy.title)}</h1>
        <p className="astra-screen-sub">{t(copy.sub)}</p>
      </div>
      {screen === "viendo" && <button type="button" className="astra-pressable astra-back-pill" onClick={onCalendar}>{t("Ver calendario")}</button>}
    </div>
    <section className="astra-filter-chips astra-chip-section">
      <div>
        <div className="astra-filter-title">{t("Tipo")}</div>
        <div className="astra-filter-chip-row" role="group" aria-label={t("Filtrar por tipo")}>
          {TYPE_FILTERS.map(([value, label]) => <button key={value} type="button" aria-pressed={kind === value}
            className="astra-pressable astra-filter-chip" onClick={() => onKind(value)}>{t(label)}</button>)}
          {filtered && <button type="button" className="astra-pressable astra-filter-chip astra-filter-reset" onClick={onReset}>{t("Restablecer filtros")}</button>}
        </div>
      </div>
    </section>
    {titles.length === 0 ? <EmptyState title={t(filtered ? "No encontramos ese título" : copy.empty)} text={t(filtered ? "Prueba con otro nombre o tipo." : copy.emptySub)} /> : <section className="astra-grid" aria-label={t(copy.title)}>
      {titles.map((title, index) => {
        const rating = score(title.id) ?? 0;
        const favorite = favorites.has(title.id);
        const status = following.has(title.id) ? "viendo" : watchlist.has(title.id) ? "porver" : null;
        const removable = (screen === "por-ver" && watchlist.has(title.id)) || (screen === "viendo" && following.has(title.id));
        return <div key={title.id} className="astra-card">
          <div className="astra-card-poster" onClick={() => onOpen(title)}>
            <PosterFill url={title.posterUrl} title={title.name} eager={index < 2} />
            <span className="astra-card-type" data-type={title.mediaType}>{t(TYPE_LABEL[title.mediaType])}</span>
            <button type="button" className="astra-card-fav" aria-pressed={favorite} disabled={disabled}
              aria-label={t(favorite ? "Quitar de Favoritas: {name}" : "Añadir a Favoritas: {name}", { name: title.name })}
              onClick={event => { event.stopPropagation(); onFavorite(title); }}>♥</button>
            {status && <span className="astra-card-status" data-status={status}>{t(status === "viendo" ? "Viendo" : "Por ver")}</span>}
          </div>
          <div className="astra-card-body">
            <button type="button" className="astra-card-title" onClick={() => onOpen(title)} aria-label={t("Ver ficha de {name}", { name: title.name })}>{title.name}</button>
            <div className="astra-card-meta">{(title.year ?? "—") + " · " + t(TYPE_LABEL[title.mediaType])}</div>
            <div className="astra-card-rating">
              <StarRow value={rating} size={16} />
              <span data-rated={rating > 0}>{rating > 0 ? `${fmt(rating)}/5` : t("Puntuar")}</span>
            </div>
            {removable && <button type="button" className="astra-pressable astra-card-btn" data-remove="true" disabled={disabled}
              aria-label={t("Quitar de la lista: {name}", { name: title.name })} onClick={() => onRemove(title)}>{t("Quitar de la lista")}</button>}
          </div>
        </div>;
      })}
    </section>}
  </section>;
}
