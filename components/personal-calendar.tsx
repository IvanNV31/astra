"use client";

import { useState } from "react";
import type { PersonalTitle } from "@/lib/personal-collection";
import { eventLabel, type AgendaEntry } from "@/lib/release-calendar";
import { genreLabel } from "@/lib/i18n";
import { CatalogInformation } from "./catalog-search";
import { PersonalFeedback, useReleaseAgenda } from "./personal-collection";
import { PosterFill } from "./ui";
import { titleReminder } from "@/lib/notifications";
import { reminderSummary, TitleReminderSheet, useNotificationPreferences } from "./notification-preferences";
import { useT } from "./i18n";

// AST-044: calendario mensual con agenda de episodios y estrenos reales (TMDB/AniList vía
// el proxy de catálogo con caché) de los títulos que sigue la cuenta. AST-060: cada serie o
// anime tiene su aviso (por defecto, a medida o apagado), como en Astra original.
const UPCOMING_DAYS = 20;
const isoDay = (y: number, m: number, d: number) => `${y}-${String(m + 1).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
const parse = (iso: string) => new Date(`${iso}T00:00:00`);
const kindLabel = (title: PersonalTitle) => title.mediaType === "movie" ? "Película" : title.mediaType === "anime" ? "Anime" : "Serie";

export function PersonalCalendar({ navigate }: { navigate: (view: string) => void }) {
  const { state, following, followed, loader, agenda } = useReleaseAgenda();
  const { t, lang, locale } = useT();
  // La semana empieza el lunes en español y el domingo en inglés (EE. UU.).
  const weekStart = lang === "en" ? 0 : 1;
  const formatDate = (iso: string) => new Intl.DateTimeFormat(locale, { weekday: "long", day: "numeric", month: "long" }).format(parse(iso));
  const weekdays = Array.from({ length: 7 }, (_, i) => new Intl.DateTimeFormat(locale, { weekday: "short" }).format(new Date(2024, 0, 7 + weekStart + i)));
  const today = new Date();
  const todayIso = isoDay(today.getFullYear(), today.getMonth(), today.getDate());
  const [cursor, setCursor] = useState(() => ({ y: today.getFullYear(), m: today.getMonth() }));
  const [selectedState, setSelected] = useState<string | null | undefined>(undefined);
  const [opened, setOpened] = useState<PersonalTitle | null>(null);
  const [reminderFor, setReminderFor] = useState<PersonalTitle | null>(null);
  const notificationPrefs = useNotificationPreferences();

  const byDate = agenda.byDay;
  const loading = state.status === "loading" || (agenda.pending > 0 && agenda.days.length === 0);
  const monthPrefix = isoDay(cursor.y, cursor.m, 1).slice(0, 7);
  const monthDates = agenda.days.filter(date => date.startsWith(monthPrefix));
  // Al abrir un mes se elige el estreno más cercano, salvo que el usuario ya eligiera otro día.
  const selected = selectedState === undefined ? monthDates.find(date => date >= todayIso) ?? monthDates[0] ?? null : selectedState;
  const activeSelected = selected?.startsWith(monthPrefix) ? selected : null;
  const visibleDates = activeSelected ? [activeSelected] : agenda.days.filter(date => date >= todayIso).slice(0, UPCOMING_DAYS);
  const visibleCount = visibleDates.reduce((total, date) => total + (byDate.get(date)?.length ?? 0), 0);
  const monthCount = monthDates.reduce((total, date) => total + (byDate.get(date)?.length ?? 0), 0);

  const firstWeekday = (new Date(cursor.y, cursor.m, 1).getDay() - weekStart + 7) % 7;
  const daysInMonth = new Date(cursor.y, cursor.m + 1, 0).getDate();
  const cells: (number | null)[] = [...Array.from({ length: firstWeekday }, () => null), ...Array.from({ length: daysInMonth }, (_, i) => i + 1)];
  while (cells.length % 7 !== 0) cells.push(null);
  const shift = (delta: number) => {
    const next = new Date(cursor.y, cursor.m + delta, 1);
    setCursor({ y: next.getFullYear(), m: next.getMonth() });
    setSelected(undefined);
  };
  const goToday = () => { setCursor({ y: today.getFullYear(), m: today.getMonth() }); setSelected(todayIso); };

  const renderEntry = ({ key, title, event, time }: AgendaEntry<PersonalTitle>) => <article className={`ac-entry${title.mediaType === "movie" ? " is-movie" : ""}`} key={key}>
    <button type="button" className="ac-entry-open" onClick={() => setOpened(title)} aria-label={`${t("Ver ficha de {name}", { name: title.name })} · ${eventLabel(event, title.mediaType, t)}`}>
      <span className="ac-poster" aria-hidden="true"><PosterFill url={title.posterUrl} title={title.name} size="w185" /></span>
      <span className="ac-entry-copy">
        <span className="ac-entry-meta"><span className="ac-episode-tag">{eventLabel(event, title.mediaType, t)}</span><span>{t(kindLabel(title))}</span>{time && <time dateTime={event.airingAt ?? undefined}>{time}</time>}</span>
        <strong>{title.name}</strong>
        <span className="ac-episode-name">{event.name || title.genres.slice(0, 2).map(genre => genreLabel(lang, genre)).join(" · ") || t("Estreno del título")}</span>
      </span>
      <span className="ac-open-arrow" aria-hidden="true">↗</span>
    </button>
    {title.mediaType !== "movie" && (() => {
      const reminder = titleReminder(notificationPrefs, title.id, "episodes");
      const summary = reminder.state === "default" ? t("Por defecto") : reminderSummary(reminder.offsets, t);
      return <button type="button" className={`ac-reminder is-${reminder.state}`} onClick={() => setReminderFor(title)}
        aria-label={`${t("Aviso")}: ${title.name} · ${summary}`}>
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9" /><path d="M13.73 21a2 2 0 0 1-3.46 0" />{reminder.state === "off" && <path d="M4 4l16 16" />}</svg>
        <span>{t("Aviso")}</span><strong>{summary}</strong><span aria-hidden="true">›</span>
      </button>;
    })()}
  </article>;

  return <div className="astra-calendar" role="region" aria-label={t("Calendario personal")}>
    <header className="ac-header">
      <div>
        <span className="astra-eyebrow">{t("Tu próxima sesión")}</span>
        <h1 tabIndex={-1}>{t("Calendario")}</h1>
        <p>{t("Estrenos y episodios de tu colección.")}</p>
      </div>
    </header>
    <PersonalFeedback />
    <button type="button" onClick={() => navigate("viendo")} className="ac-watching">
      <span className="ac-watching-icon" aria-hidden="true">▷</span>
      <span><strong>{t("Viendo ahora")}<em className="ac-watching-count">{following.size}</em></strong><small>{t("{count} · Series y anime en progreso", { count: following.size })}</small></span>
      <span aria-hidden="true">↗</span>
    </button>

    {agenda.failed.length > 0 && <div className="catalog-errors">
      <p role="alert">{t("No pudimos consultar las fechas de {name}. El resto del calendario sigue disponible.", { name: agenda.failed.length === 1 ? agenda.failed[0].name : t("{count} títulos", { count: agenda.failed.length }) })}</p>
      <button type="button" onClick={() => loader.retry(agenda.failed)}>{t("Reintentar fechas")}</button>
    </div>}
    {!loading && agenda.days.length === 0 ? <section className="ac-empty">
      <span className="ac-empty-icon" aria-hidden="true">▦</span>
      <h2>{t("Tu calendario está vacío")}</h2>
      <p>{t(followed.length ? agenda.pending ? "Consultando fechas…" : "Los títulos que sigues aún no tienen fechas confirmadas." : "Abre una serie o anime y actívale «Seguir para calendario».")}</p>
    </section> : <div className="ac-layout">
      <section className="ac-month" aria-label={new Intl.DateTimeFormat(locale, { month: "long", year: "numeric" }).format(new Date(cursor.y, cursor.m, 1))}>
        <div className="ac-month-header">
          <div><span className="ac-kicker">{cursor.y}</span><h2>{new Intl.DateTimeFormat(locale, { month: "long" }).format(new Date(cursor.y, cursor.m, 1))}<span className="ac-month-year"> {cursor.y}</span></h2></div>
          <div className="ac-month-nav">
            <button type="button" onClick={() => shift(-1)} aria-label={t("Mes anterior")}>‹</button>
            <button type="button" className="ac-today" onClick={goToday}>{t("hoy")}</button>
            <button type="button" onClick={() => shift(1)} aria-label={t("Mes siguiente")}>›</button>
          </div>
        </div>
        <div className="ac-weekdays" aria-hidden="true">{weekdays.map((day, index) => <span key={index}>{day.replace(/\.$/, "")}</span>)}</div>
        <div className="ac-days">{cells.map((day, index) => {
          if (day === null) return <span key={index} />;
          const iso = isoDay(cursor.y, cursor.m, day);
          const dayEntries = byDate.get(iso) ?? [];
          return <button type="button" key={index} className={`ac-day${dayEntries.length ? " has-events" : ""}${iso < todayIso ? " is-past" : ""}`}
            aria-pressed={iso === selected} aria-current={iso === todayIso ? "date" : undefined}
            aria-label={`${formatDate(iso)}${dayEntries.length ? ` · ${t(dayEntries.length === 1 ? "{count} evento" : "{count} eventos", { count: dayEntries.length })}` : ""}`}
            onClick={() => setSelected(iso === selected ? null : iso)}>
            <span>{day}</span>
            <span className="ac-day-dots" aria-hidden="true">
              {dayEntries.some(entry => entry.title.mediaType !== "movie") && <i />}
              {dayEntries.some(entry => entry.title.mediaType === "movie") && <i className="is-movie" />}
            </span>
          </button>;
        })}</div>
        <div className="ac-legend"><span><i />{t("Series")}</span><span><i className="is-movie" />{t("Películas")}</span><span className="ac-today-key">{t("hoy")}</span></div>
        <div className="ac-month-summary"><strong>{loading ? "…" : monthCount}</strong><span>{t("episodios y estrenos este mes")}</span></div>
      </section>

      <section className="ac-agenda" aria-labelledby="calendar-agenda-heading">
        <div className="ac-agenda-header">
          <div><span className="ac-kicker">{t("En tu agenda")}{loading ? "" : ` · ${visibleCount}`}</span><h2 id="calendar-agenda-heading">{activeSelected ? formatDate(activeSelected) : t("Próximos")}</h2></div>
          {activeSelected && <button type="button" onClick={() => setSelected(null)}>{t("Ver próximos")}</button>}
        </div>
        {loading ? <div className="ac-agenda-loading" role="status" aria-label={t("Cargando estrenos")}>
          {[0, 1, 2].map(row => <div key={row} className="ac-agenda-loading-row" aria-hidden="true">
            <div className="astra-skeleton" style={{ width: 52, height: 78, borderRadius: 10, flexShrink: 0 }} />
            <div style={{ flex: 1, minWidth: 0 }}>
              <div className="astra-skeleton" style={{ borderRadius: 12, height: 11, width: "38%" }} />
              <div className="astra-skeleton" style={{ borderRadius: 12, height: 15, width: "72%", marginTop: 9 }} />
              <div className="astra-skeleton" style={{ borderRadius: 12, height: 11, width: "52%", marginTop: 9 }} />
            </div>
          </div>)}
        </div> : visibleCount > 0 ? <div className="ac-agenda-groups">{visibleDates.map(date => <section key={date} className="ac-date-group">
          {!activeSelected && <h3><time dateTime={date}>{formatDate(date)}</time>{date === todayIso && <span>{t("hoy")}</span>}</h3>}
          {(byDate.get(date) ?? []).map(renderEntry)}
        </section>)}</div> : <div className="ac-empty ac-empty-day">
          <span className="ac-empty-icon" aria-hidden="true">—</span>
          <h3>{t("Sin estrenos por aquí")}</h3>
          <p>{t(activeSelected ? "Elige otra fecha o mira lo que viene." : "Aún no hay próximos estrenos programados.")}</p>
        </div>}
      </section>
    </div>}
    {!loading && agenda.undated.length > 0 && <section className="ac-undated" aria-labelledby="calendar-undated-heading">
      <h2 id="calendar-undated-heading">{t("Sin fecha confirmada")}</h2>
      <p>{t("El proveedor aún no publica próximos episodios o estrenos para estos títulos.")}</p>
      <ul>{agenda.undated.map(title => <li key={title.id}><button type="button" onClick={() => setOpened(title)} aria-label={t("Ver ficha de {name}", { name: title.name })}>{title.name}<small>{t(kindLabel(title))}</small></button></li>)}</ul>
    </section>}
    {opened && <CatalogInformation key={opened.id} item={opened} onClose={() => setOpened(null)} />}
    {reminderFor && <TitleReminderSheet key={reminderFor.id} titleId={reminderFor.id} name={reminderFor.name} category="episodes" onClose={() => setReminderFor(null)} />}
  </div>;
}
