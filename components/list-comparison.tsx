"use client";
import { useEffect, useRef, useState, useSyncExternalStore, type CSSProperties } from "react";
import { ListComparisonController, type ComparedTitle, type ListDetail as ComparedList } from "@/lib/list-comparison";
import { getSupabaseClient } from "@/lib/supabase-client";
import { usePersonalCollection } from "./personal-collection";
import { StarRow } from "./star-row";
import { useT } from "./i18n";
import styles from "./lists-overlay.module.css";

// Listas compartidas: notas de cada participante bajo el póster y hoja de comparación,
// como en Astra original. Se actualiza en vivo; no hace falta ningún botón de recarga.
const PERSON_COLORS = ["#ff8a5b", "#8b6bff", "#2fbf8f", "#ffb100", "#5b8def", "#e15cc0"];
type Person = { id: string; name: string; username: string; color: string; score: number | null };

export function useListComparison(listId: string) {
  const { controller: collection, state: personal } = usePersonalCollection();
  const [controller] = useState(() => new ListComparisonController(listId, collection.userId, getSupabaseClient()!, () => void collection.refreshIfReady()));
  const state = useSyncExternalStore(controller.subscribe, controller.getSnapshot, controller.getSnapshot);
  useEffect(() => controller.start(), [controller]);
  // Una nota propia nueva se refleja en la comparación sin esperar al canal en vivo.
  const ratingsKey = personal.ratings.map(row => `${row.title_id}:${row.season_id}:${row.score}`).join("|");
  const first = useRef(true);
  useEffect(() => { if (first.current) { first.current = false; return; } void controller.refresh(); }, [controller, ratingsKey]);
  return { state, controller };
}

export function peopleFor(detail: ComparedList, title: ComparedTitle): Person[] {
  return detail.participants.map((person, index) => ({ id: person.id, name: person.name, username: person.username,
    color: PERSON_COLORS[index % PERSON_COLORS.length], score: title.opinions.find(opinion => opinion.user_id === person.id)?.score ?? null }));
}
const format = (value: number, locale: string) => value.toLocaleString(locale, { minimumFractionDigits: 1, maximumFractionDigits: 1 });
function summary(people: Person[]) {
  const scores = people.flatMap(person => person.score == null ? [] : [person.score]);
  return { rated: scores.length, average: scores.length ? scores.reduce((sum, value) => sum + value, 0) / scores.length : null,
    low: scores.length ? Math.min(...scores) : 0, high: scores.length ? Math.max(...scores) : 0 };
}
function RatingAvatar({ person, own, pending = false }: { person: Person; own: boolean; pending?: boolean }) {
  return <span className={styles.ratingAvatar} data-own={own} data-pending={pending} style={{ "--rating-color": person.color } as CSSProperties} aria-hidden="true">
    {pending ? "+" : (person.name.trim() || person.username).slice(0, 1).toLocaleUpperCase()}
  </span>;
}

export function PosterRatings({ title, people, viewerId, onOpen }: { title: ComparedTitle; people: Person[]; viewerId: string; onOpen(): void }) {
  const { t, locale } = useT();
  const { rated, average, low, high } = summary(people);
  const own = people.find(person => person.id === viewerId);
  const others = people.filter(person => person.id !== viewerId && (rated ? person.score != null : true));
  const visible = [...(own ? [own] : []), ...others].slice(0, 3);
  const extra = others.length + Number(!!own) - visible.length;
  const lanes = new Map<number, number>();
  return <button type="button" className={styles.posterRatings} onClick={onOpen}
    data-mood={rated > 1 ? (high - low <= 0.5 ? "agree" : high - low >= 2 ? "split" : undefined) : undefined}
    aria-label={`${t("Notas de la lista: {name}", { name: title.item.name })} · ${average == null ? t("Sin puntuar") : `${format(average, locale)}/5 · ${t("{rated} de {total} puntuaron", { rated, total: people.length })}`}`}>
    <span className={styles.posterRatingsTop} aria-hidden="true">
      <span className={styles.ratingStack} data-empty={average == null}>
        {visible.map(person => <RatingAvatar key={person.id} person={person} own={person.id === viewerId} pending={person.id === viewerId && person.score == null} />)}
        {extra > 0 && <span className={styles.ratingExtra}>+{extra}</span>}
      </span>
      {average != null && rated < people.length && <span className={styles.ratingCount}>{rated}/{people.length}</span>}
      <span className={styles.ratingAverage}>{average == null ? t("Sin puntuar") : `★ ${format(average, locale)}`}</span>
    </span>
    {average != null && <span className={styles.ratingScale} aria-hidden="true">
      {rated >= 4 && <span className={styles.ratingRange} style={{ left: `${low * 20}%`, width: `${(high - low) * 20}%` }} />}
      {people.filter(person => person.score != null).map(person => {
        const bucket = Math.round(person.score! * 10), lane = lanes.get(bucket) ?? 0;
        lanes.set(bucket, lane + 1);
        return <span key={person.id} className={styles.ratingDot} style={{ left: `calc(${person.score! * 20}% + ${Math.floor(lane / 3) * (person.score! >= 4.9 ? -3 : 3)}px)`, background: person.color, top: (lane % 3 - 1) * 3 }} />;
      })}
    </span>}
  </button>;
}

export function ComparisonSheet({ title, people, viewerId, onClose }: { title: ComparedTitle; people: Person[]; viewerId: string; onClose(): void }) {
  const { t, locale } = useT();
  const { controller, state } = usePersonalCollection();
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => { const node = dialog.current; node?.showModal(); return () => node?.close(); }, []);
  const { rated, average, low, high } = summary(people);
  const own = people.find(person => person.id === viewerId);
  const personal = state.titles.find(row => row.id === title.id);
  const granular = personal ? personal.ratingMode === "season" : title.item.mediaType !== "movie";
  let caption = t("Sin puntuar");
  if (average != null) {
    caption = t("{rated} de {total} puntuaron", { rated, total: people.length });
    if (rated > 1) caption = `${high - low === 0 ? t("Todos coinciden") : high - low >= 2 ? t("Opiniones divididas: {low}–{high}", { low: format(low, locale), high: format(high, locale) })
      : t("Entre {low} y {high}", { low: format(low, locale), high: format(high, locale) })} · ${caption}`;
  }
  return <dialog ref={dialog} className={`astra-season-progress ${styles.comparisonSheet}`} aria-labelledby="comparison-title"
    onCancel={event => { event.preventDefault(); onClose(); }} onClick={event => { if (event.target === event.currentTarget) onClose(); }}>
    <div className="astra-season-progress-body">
      <header>
        <div className="astra-season-progress-title"><h2 id="comparison-title">{title.item.name}</h2></div>
        <button className="astra-season-progress-close" type="button" onClick={onClose} aria-label={t("Cerrar")} autoFocus>
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true"><path d="m6 6 12 12M18 6 6 18" /></svg>
        </button>
      </header>
      <div className={styles.comparisonSummary} aria-live="polite">
        {average != null && <strong>★ {format(average, locale)}</strong>}
        <span>{caption}</span>
      </div>
      <ul className={styles.sharedRatingsPeople}>
        {[...people].sort((a, b) => (b.score ?? -1) - (a.score ?? -1)).map(person => <li key={person.id} data-unrated={person.score == null}>
          <RatingAvatar person={person} own={person.id === viewerId} pending={person.id === viewerId && person.score == null} />
          <strong className={styles.ratingPersonName}>{person.name || `@${person.username}`}{person.id === viewerId && <span className={styles.ratingSelf}> ({t("tú")})</span>}</strong>
          <span className={styles.ratingPersonScore}>{person.score != null ? `${format(person.score, locale)} / 5` : t("Sin puntuar")}</span>
          {person.score != null && <span className={styles.ratingBar} aria-hidden="true" style={{ "--rating-color": person.color, "--rating-fill": `${person.score * 20}%` } as CSSProperties} />}
        </li>)}
      </ul>
      <div className={styles.ratingEditor}>
        <strong>{t("Tu nota")}</strong>
        {granular ? <p>{t("En series y anime tu nota es la media de tus temporadas. Puntúalas desde la ficha.")}</p>
          : <div className={styles.ratingEditorControl} aria-busy={state.busy}>
            <strong>{own?.score != null ? format(own.score, locale) : "—"}</strong>
            <div>
              <StarRow value={own?.score ?? 0} size={32} label={t("Tu nota")} disabled={state.status !== "ready"}
                onPick={value => void controller.rate(title.id, null, value === own?.score ? null : value)} />
              <small>{t("Toca la mitad izquierda de una estrella para media nota.")}</small>
            </div>
          </div>}
      </div>
    </div>
  </dialog>;
}
