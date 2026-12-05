"use client";

import { useState } from "react";
import { ArrowRight, ChevronLeft, ChevronRight } from "lucide-react";
import type { PersonalTitle } from "@/lib/personal-collection";
import { CatalogInformation, CatalogPoster } from "./catalog-search";
import { followedTitles, PersonalFeedback, usePersonalCollection } from "./personal-collection";
import { EmptyState, LoadingState } from "./ui";

const calendarDate = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Panama", year: "numeric", month: "2-digit", day: "2-digit" });
const dateLabel = new Intl.DateTimeFormat("es", { timeZone: "UTC", dateStyle: "long" });
function dateKey(year: number, month: number, day: number) {
  return `${year}-${String(month + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

export function PersonalCalendar({ navigate }: { navigate: (view: string) => void }) {
  const { state } = usePersonalCollection();
  const [selected, setSelected] = useState(() => calendarDate.format(new Date()));
  const [opened, setOpened] = useState<PersonalTitle | null>(null);
  const [year, monthNumber] = selected.split("-").map(Number);
  const month = monthNumber - 1;
  const following = followedTitles(state);
  const titles = state.titles.filter(title => following.has(title.id));
  const events = new Set(titles.map(title => title.releaseDate).filter(Boolean));
  const dayTitles = titles.filter(title => title.releaseDate === selected);
  const monthStart = new Date(year, month, 1);
  const offset = (monthStart.getDay() + 6) % 7;
  const days = new Date(year, month + 1, 0).getDate();
  const monthName = monthStart.toLocaleDateString("es", { month: "long", year: "numeric" });

  function shiftMonth(delta: number) {
    const next = new Date(year, month + delta, 1);
    setSelected(dateKey(next.getFullYear(), next.getMonth(), 1));
  }

  return <section aria-label="Calendario personal">
    <header className="page-heading">
      <div><h1 tabIndex={-1}>Calendario</h1><p>Fechas de estreno de los títulos que sigues.</p></div>
      <button className="button" onClick={() => navigate("viendo")}>Ver Viendo <ArrowRight size={16} /></button>
    </header>
    <PersonalFeedback />
    {state.status === "loading" && <LoadingState label="Cargando tu seguimiento…" />}
    {state.status === "ready" && <>
      <section className="calendar-panel">
        <div className="calendar-heading"><h2>{monthName}</h2><div>
          <button className="icon-button" aria-label="Mes anterior" onClick={() => shiftMonth(-1)}><ChevronLeft size={19} /></button>
          <button className="icon-button" aria-label="Mes siguiente" onClick={() => shiftMonth(1)}><ChevronRight size={19} /></button>
        </div></div>
        <div className="calendar-grid">
          {["L", "M", "X", "J", "V", "S", "D"].map((day, index) => <span className="weekday" key={index}>{day}</span>)}
          {Array.from({ length: offset }, (_, index) => <span key={`blank-${index}`} />)}
          {Array.from({ length: days }, (_, index) => {
            const day = index + 1, date = dateKey(year, month, day), hasRelease = events.has(date);
            return <button key={date} className={`calendar-day${selected === date ? " selected" : ""}`}
              aria-label={`${day} de ${monthName}${hasRelease ? ", con estreno" : ""}`} aria-pressed={selected === date}
              onClick={() => setSelected(date)}>{day}{hasRelease && <i />}</button>;
          })}
        </div>
      </section>
      <section className="section"><h2>{dateLabel.format(new Date(`${selected}T00:00:00Z`))}</h2>
        {dayTitles.length ? dayTitles.map(title => <button className="agenda-item" key={title.id} onClick={() => setOpened(title)}>
          <strong>{title.name}</strong><span>Estreno del título</span><ArrowRight size={16} />
        </button>) : <p className="form-hint">Ningún título seguido tiene un estreno registrado para este día.</p>}
      </section>
      <section className="section" aria-label="Títulos seguidos"><h2>Títulos seguidos</h2>
        {titles.length ? <div className="title-grid">{titles.map(title => <article className="catalog-card" key={title.id}>
          <button className="catalog-open" aria-label={`Ver ficha de ${title.name}`} onClick={() => setOpened(title)}><CatalogPoster item={title} /><strong>{title.name}</strong></button>
          {title.releaseDate ? <button className="text-button" onClick={() => setSelected(title.releaseDate!)}>
            {dateLabel.format(new Date(`${title.releaseDate}T00:00:00Z`))}
          </button> : <span className="card-meta">Estreno sin fecha confirmada</span>}
        </article>)}</div> : <EmptyState title="Aún no sigues títulos" text="Activa el seguimiento en la ficha de una serie o anime." />}
      </section>
    </>}
    {opened && <CatalogInformation key={opened.id} item={opened} onClose={() => setOpened(null)} />}
  </section>;
}
