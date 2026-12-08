"use client";

import { useState } from "react";
import type { PersonalTitle } from "@/lib/personal-collection";
import { CatalogInformation } from "./catalog-search";
import { followedTitles, PersonalFeedback, usePersonalCollection } from "./personal-collection";
import { PosterFill } from "./ui";

// Calendario mensual con agenda. Cada título seguido aporta su
// fecha de estreno; los recordatorios y «Mis planes» quedan fuera de la entrega.
const LOCALE = "es-ES";
const isoDay = (y: number, m: number, d: number) => `${y}-${String(m + 1).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
const parse = (iso: string) => new Date(`${iso}T00:00:00`);
const formatDate = (iso: string) => new Intl.DateTimeFormat(LOCALE, { weekday: "long", day: "numeric", month: "long" }).format(parse(iso));
const weekdays = Array.from({ length: 7 }, (_, i) => new Intl.DateTimeFormat(LOCALE, { weekday: "short" }).format(new Date(2024, 0, 8 + i)));

export function PersonalCalendar({ navigate }: { navigate: (view: string) => void }) {
  const { state } = usePersonalCollection();
  const today = new Date();
  const todayIso = isoDay(today.getFullYear(), today.getMonth(), today.getDate());
  const [cursor, setCursor] = useState(() => ({ y: today.getFullYear(), m: today.getMonth() }));
  const [selectedState, setSelected] = useState<string | null | undefined>(undefined);
  const [opened, setOpened] = useState<PersonalTitle | null>(null);

  const loading = state.status === "loading";
  const following = followedTitles(state);
  const followed = state.titles.filter(title => following.has(title.id));
  const entries = followed.filter(title => title.releaseDate).sort((a, b) => a.releaseDate!.localeCompare(b.releaseDate!) || a.name.localeCompare(b.name, "es"));
  const byDate = new Map<string, PersonalTitle[]>();
  for (const title of entries) byDate.set(title.releaseDate!, [...(byDate.get(title.releaseDate!) ?? []), title]);
  const listDates = [...byDate.keys()];
  const monthPrefix = isoDay(cursor.y, cursor.m, 1).slice(0, 7);
  const monthDates = listDates.filter(date => date.startsWith(monthPrefix));
  // Al abrir un mes se elige el estreno más cercano, salvo que el usuario ya eligiera otro día.
  const selected = selectedState === undefined ? monthDates.find(date => date >= todayIso) ?? monthDates[0] ?? null : selectedState;
  const activeSelected = selected?.startsWith(monthPrefix) ? selected : null;
  const visibleDates = activeSelected ? [activeSelected] : listDates.filter(date => date >= todayIso);
  const visibleCount = visibleDates.reduce((total, date) => total + (byDate.get(date)?.length ?? 0), 0);
  const monthCount = monthDates.reduce((total, date) => total + (byDate.get(date)?.length ?? 0), 0);

  const firstWeekday = (new Date(cursor.y, cursor.m, 1).getDay() - 1 + 7) % 7;
  const daysInMonth = new Date(cursor.y, cursor.m + 1, 0).getDate();
  const cells: (number | null)[] = [...Array.from({ length: firstWeekday }, () => null), ...Array.from({ length: daysInMonth }, (_, i) => i + 1)];
  while (cells.length % 7 !== 0) cells.push(null);
  const shift = (delta: number) => {
    const next = new Date(cursor.y, cursor.m + delta, 1);
    setCursor({ y: next.getFullYear(), m: next.getMonth() });
    setSelected(undefined);
  };
  const goToday = () => { setCursor({ y: today.getFullYear(), m: today.getMonth() }); setSelected(todayIso); };

  const renderEntry = (title: PersonalTitle) => <article className={`ac-entry${title.mediaType === "movie" ? " is-movie" : ""}`} key={title.id}>
    <button type="button" className="ac-entry-open" onClick={() => setOpened(title)} aria-label={`Ver ficha de ${title.name}`}>
      <span className="ac-poster" aria-hidden="true"><PosterFill url={title.posterUrl} title={title.name} /></span>
      <span className="ac-entry-copy">
        <span className="ac-entry-meta"><span className="ac-episode-tag">Estreno</span><span>{title.mediaType === "movie" ? "Película" : title.mediaType === "anime" ? "Anime" : "Serie"}</span></span>
        <strong>{title.name}</strong>
        <span className="ac-episode-name">{title.genres.slice(0, 2).join(" · ") || "Estreno del título"}</span>
      </span>
      <span className="ac-open-arrow" aria-hidden="true">↗</span>
    </button>
  </article>;

  return <div className="astra-calendar" aria-label="Calendario personal">
    <header className="ac-header">
      <div>
        <span className="astra-eyebrow">Tu próxima sesión</span>
        <h1 tabIndex={-1}>Calendario</h1>
        <p>Estrenos de los títulos que sigues.</p>
      </div>
    </header>
    <PersonalFeedback />
    <button type="button" onClick={() => navigate("viendo")} className="ac-watching">
      <span className="ac-watching-icon" aria-hidden="true">▷</span>
      <span><strong>Viendo ahora<em className="ac-watching-count">{following.size}</em></strong><small>{following.size} · Series y anime en progreso</small></span>
      <span aria-hidden="true">↗</span>
    </button>

    {!loading && entries.length === 0 ? <section className="ac-empty">
      <span className="ac-empty-icon" aria-hidden="true">▦</span>
      <h2>Tu calendario está vacío</h2>
      <p>{followed.length ? "Los títulos que sigues aún no tienen fecha de estreno confirmada." : "Abre una serie o anime y actívale «Seguir para calendario»."}</p>
    </section> : <div className="ac-layout">
      <section className="ac-month" aria-label={new Intl.DateTimeFormat(LOCALE, { month: "long", year: "numeric" }).format(new Date(cursor.y, cursor.m, 1))}>
        <div className="ac-month-header">
          <div><span className="ac-kicker">{cursor.y}</span><h2>{new Intl.DateTimeFormat(LOCALE, { month: "long" }).format(new Date(cursor.y, cursor.m, 1))}<span className="ac-month-year"> {cursor.y}</span></h2></div>
          <div className="ac-month-nav">
            <button type="button" onClick={() => shift(-1)} aria-label="Mes anterior">‹</button>
            <button type="button" className="ac-today" onClick={goToday}>hoy</button>
            <button type="button" onClick={() => shift(1)} aria-label="Mes siguiente">›</button>
          </div>
        </div>
        <div className="ac-weekdays" aria-hidden="true">{weekdays.map((day, index) => <span key={index}>{day.replace(/\.$/, "")}</span>)}</div>
        <div className="ac-days">{cells.map((day, index) => {
          if (day === null) return <span key={index} />;
          const iso = isoDay(cursor.y, cursor.m, day);
          const dayEntries = byDate.get(iso) ?? [];
          return <button type="button" key={index} className={`ac-day${dayEntries.length ? " has-events" : ""}${iso < todayIso ? " is-past" : ""}`}
            aria-pressed={iso === selected} aria-current={iso === todayIso ? "date" : undefined}
            aria-label={`${formatDate(iso)}${dayEntries.length ? ` · ${dayEntries.length} estrenos` : ""}`}
            onClick={() => setSelected(iso === selected ? null : iso)}>
            <span>{day}</span>
            <span className="ac-day-dots" aria-hidden="true">
              {dayEntries.some(title => title.mediaType !== "movie") && <i />}
              {dayEntries.some(title => title.mediaType === "movie") && <i className="is-movie" />}
            </span>
          </button>;
        })}</div>
        <div className="ac-legend"><span><i />Series</span><span><i className="is-movie" />Películas</span><span className="ac-today-key">hoy</span></div>
        <div className="ac-month-summary"><strong>{loading ? "…" : monthCount}</strong><span>estrenos este mes</span></div>
      </section>

      <section className="ac-agenda" aria-labelledby="calendar-agenda-heading">
        <div className="ac-agenda-header">
          <div><span className="ac-kicker">En tu agenda{loading ? "" : ` · ${visibleCount}`}</span><h2 id="calendar-agenda-heading">{activeSelected ? formatDate(activeSelected) : "Próximos"}</h2></div>
          {activeSelected && <button type="button" onClick={() => setSelected(null)}>Ver próximos</button>}
        </div>
        {loading ? <div className="ac-agenda-loading" role="status" aria-label="Cargando estrenos">
          {[0, 1, 2].map(row => <div key={row} className="ac-agenda-loading-row" aria-hidden="true">
            <div className="astra-skeleton" style={{ width: 52, height: 78, borderRadius: 10, flexShrink: 0 }} />
            <div style={{ flex: 1, minWidth: 0 }}>
              <div className="astra-skeleton" style={{ borderRadius: 12, height: 11, width: "38%" }} />
              <div className="astra-skeleton" style={{ borderRadius: 12, height: 15, width: "72%", marginTop: 9 }} />
              <div className="astra-skeleton" style={{ borderRadius: 12, height: 11, width: "52%", marginTop: 9 }} />
            </div>
          </div>)}
        </div> : visibleCount > 0 ? <div className="ac-agenda-groups">{visibleDates.map(date => <section key={date} className="ac-date-group">
          {!activeSelected && <h3><time dateTime={date}>{formatDate(date)}</time>{date === todayIso && <span>hoy</span>}</h3>}
          {(byDate.get(date) ?? []).map(renderEntry)}
        </section>)}</div> : <div className="ac-empty ac-empty-day">
          <span className="ac-empty-icon" aria-hidden="true">—</span>
          <h3>Sin estrenos por aquí</h3>
          <p>{activeSelected ? "Elige otra fecha o mira lo que viene." : "Aún no hay próximos estrenos programados."}</p>
        </div>}
      </section>
    </div>}
    {opened && <CatalogInformation key={opened.id} item={opened} onClose={() => setOpened(null)} />}
  </div>;
}
