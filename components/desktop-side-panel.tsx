"use client";

import { useSyncExternalStore } from "react";
import { personalAverage, selectPersonalTitles } from "@/lib/personal-collection";
import { followedTitles, usePersonalCollection } from "./personal-collection";

// Panel derecho de escritorio (≥1280px): radar y próximos estrenos.
// La actividad de amigos queda fuera de la entrega.
const panelQuery = "(min-width: 1280px)";
const TYPE_LABEL = { movie: "Película", series: "Serie", anime: "Anime" } as const;
const MAX_UPCOMING = 4;
const iso = (date: Date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;

function subscribe(notify: () => void) {
  const media = window.matchMedia(panelQuery);
  media.addEventListener("change", notify);
  return () => media.removeEventListener("change", notify);
}

export function DesktopSidePanel({ onOpenCalendar }: { onOpenCalendar: () => void }) {
  const visible = useSyncExternalStore(subscribe, () => window.matchMedia(panelQuery).matches, () => false);
  const { state } = usePersonalCollection();
  if (!visible) return null;
  const rated = new Set(state.ratings.map(row => row.title_id));
  const titles = selectPersonalTitles(state, rated, "", "all", "recent");
  const counts = titles.reduce<Record<string, number>>((total, title) => ({ ...total, [title.mediaType]: (total[title.mediaType] ?? 0) + 1 }), {});
  const topType = Object.entries(counts).sort((a, b) => b[1] - a[1])[0]?.[0] as keyof typeof TYPE_LABEL | undefined;
  const best = [...titles].sort((a, b) => (personalAverage(state.ratings.filter(row => row.title_id === b.id)) ?? 0)
    - (personalAverage(state.ratings.filter(row => row.title_id === a.id)) ?? 0))[0];
  const now = new Date(), today = iso(now), tomorrowDate = new Date(now);
  tomorrowDate.setDate(now.getDate() + 1);
  const tomorrow = iso(tomorrowDate);
  const following = followedTitles(state);
  const upcoming = state.titles.filter(title => following.has(title.id) && title.releaseDate && title.releaseDate >= today)
    .sort((a, b) => a.releaseDate!.localeCompare(b.releaseDate!)).slice(0, MAX_UPCOMING);
  const dayLabel = (value: string) => {
    if (value === today) return "Hoy";
    if (value === tomorrow) return "Mañana";
    const [y, m, d] = value.split("-").map(Number);
    return new Date(y, m - 1, d).toLocaleDateString("es", { weekday: "short", day: "numeric" });
  };

  return <aside className="astra-desktop-panel" aria-label="Resumen">
    <section className="astra-desktop-card" aria-labelledby="desktop-radar">
      <div className="astra-desktop-card-head"><h2 id="desktop-radar">Tu radar</h2><span>Solo tú lo ves</span></div>
      <div className="astra-desktop-radar-total"><strong>{rated.size}</strong><span>Puntuadas</span></div>
      <dl className="astra-desktop-radar-facts">
        <div><dt>Tipo top</dt><dd>{topType ? TYPE_LABEL[topType] : "—"}</dd></div>
        <div><dt>Mejor puntuada</dt><dd>{best?.name ?? "—"}</dd></div>
      </dl>
    </section>
    <section className="astra-desktop-card" aria-labelledby="desktop-upcoming">
      <div className="astra-desktop-card-head"><h2 id="desktop-upcoming">Próximos estrenos</h2><button type="button" onClick={onOpenCalendar}>Ver todo</button></div>
      {state.status === "loading" ? <div className="astra-desktop-skeleton" aria-hidden="true"><i /><i /><i /></div>
        : upcoming.length === 0 ? <p className="astra-desktop-empty">Agrega series a tu calendario para ver aquí sus próximos episodios.</p>
          : <ul className="astra-desktop-list">{upcoming.map(title => <li key={title.id}><button type="button" onClick={onOpenCalendar}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <span className="astra-desktop-thumb" aria-hidden="true">{title.posterUrl && <img src={title.posterUrl} alt="" loading="lazy" />}</span>
            <span className="astra-desktop-list-copy"><strong>{title.name}</strong><small>{dayLabel(title.releaseDate!)}</small></span>
          </button></li>)}</ul>}
    </section>
  </aside>;
}
