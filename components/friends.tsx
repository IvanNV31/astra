"use client";

import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import {
  friendsStore, loadFriendRatings, removeFriend, requestFriendById, respondFriend, searchPeople, SocialError,
  type Friend, type FriendRatings, type FriendTitle, type PersonResult, type PersonRelation,
} from "@/lib/social";
import type { CatalogTitle } from "@/lib/catalog-client";
import { titleAverage } from "@/lib/personal-collection";
import { posterSize } from "@/lib/poster-size";
import { usePersonalCollection } from "./personal-collection";
import { StarRow } from "./star-row";
import { TitleDetail } from "./title-detail";
import { useT } from "./i18n";
import { initials, PersonAvatar } from "./person-avatar";

// AST-059: amigos como en Astra original (buscar desde el perfil, pestañas de amigos y
// solicitudes, perfil del amigo con sus notas), con búsqueda en vivo que muestra la relación
// de cada resultado, coincidencias de gusto y filtros por tipo.

export function useFriends() {
  const value = useSyncExternalStore(friendsStore.subscribe, friendsStore.getSnapshot, friendsStore.getSnapshot);
  useEffect(() => { friendsStore.ensure(); }, []);
  const accepted = value.friends.filter(friend => friend.status === "accepted");
  const incoming = value.friends.filter(friend => friend.status === "incoming");
  const outgoing = value.friends.filter(friend => friend.status === "outgoing");
  return { ...value, accepted, incoming, outgoing };
}

const BackIcon = () => <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M15 5l-7 7 7 7" /></svg>;
export const AddFriendIcon = () => <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
  <path d="M15 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" /><circle cx="8.5" cy="7" r="4" /><path d="M19 8v6M16 11h6" /></svg>;

function useAction() {
  const [busy, setBusy] = useState<string | null>(null);
  const [notice, setNotice] = useState("");
  const run = async (key: string, action: () => Promise<unknown>, done: string) => {
    setBusy(key); setNotice("");
    try { await action(); setNotice(done); await friendsStore.refresh(); return true; }
    catch (error) { setNotice(error instanceof SocialError ? error.message : "Algo salió mal. Inténtalo de nuevo."); return false; }
    finally { setBusy(null); }
  };
  return { busy, notice, run };
}

export type FriendsTab = "friends" | "requests";

export function FriendsScreen({ ownName, ownUsername, initialTab, onBack, onOpenFriend }: {
  ownName: string; ownUsername: string; initialTab: FriendsTab; onBack(): void; onOpenFriend(friend: Friend): void;
}) {
  const { t } = useT();
  const { status, accepted, incoming, outgoing } = useFriends();
  const [tab, setTab] = useState<FriendsTab>(initialTab);
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<PersonResult[] | null>(null);
  const [searchFailed, setSearchFailed] = useState(false);
  const { busy, notice, run } = useAction();
  const [filter, setFilter] = useState("");

  // Búsqueda en vivo con espera corta, como el original.
  useEffect(() => {
    const term = query.trim();
    let active = true;
    const timer = setTimeout(() => {
      if (term.replace(/^@/, "").length < 2) { if (active) { setResults(null); setSearchFailed(false); } return; }
      searchPeople(term).then(value => { if (active) { setResults(value); setSearchFailed(false); } })
        .catch(() => { if (active) setSearchFailed(true); });
    }, 300);
    return () => { active = false; clearTimeout(timer); };
  }, [query]);

  // La relación de cada resultado se actualiza con el estado compartido tras cada acción.
  const relation = (person: PersonResult): PersonRelation =>
    accepted.some(f => f.id === person.id) ? "accepted" : incoming.some(f => f.id === person.id) ? "incoming"
      : outgoing.some(f => f.id === person.id) ? "outgoing" : results && status === "ready" ? "none" : person.status;
  const add = (person: { id: string; display_name: string }) => run(person.id, async () => {
    const result = await requestFriendById(person.id);
    return result;
  }, "Solicitud enviada");

  const shown = filter.trim() ? accepted.filter(friend => `${friend.display_name} ${friend.username}`.toLowerCase().includes(filter.trim().toLowerCase())) : accepted;

  return <section className="astra-friends-screen" aria-labelledby="astra-friends-title">
    <button type="button" className="astra-pressable astra-back-pill" onClick={onBack}><BackIcon />{t("Volver al perfil")}</button>
    <header className="astra-friends-header">
      <div>
        <h1 id="astra-friends-title" className="astra-screen-title" tabIndex={-1}>{t("Amigos")}</h1>
        <p>{ownName} · @{ownUsername}</p>
      </div>
    </header>

    <div className="astra-friends-search" role="search">
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true"><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></svg>
      <label className="sr-only" htmlFor="astra-people-search">{t("Buscar personas por nombre o @usuario")}</label>
      <input id="astra-people-search" type="search" value={query} onChange={event => setQuery(event.target.value)}
        placeholder={t("Buscar personas por nombre o @usuario")} autoCapitalize="none" autoCorrect="off" spellCheck={false} maxLength={40} />
    </div>
    <p className="astra-social-muted astra-friends-notice" aria-live="polite">{t(notice)}</p>

    {query.trim().replace(/^@/, "").length >= 2 && <section className="astra-friends-block" aria-label={t("Resultados de búsqueda")}>
      {searchFailed && <p className="astra-social-muted">{t("No pudimos buscar personas.")}</p>}
      {!searchFailed && results === null && <div className="astra-skeleton" style={{ height: 62, borderRadius: 16 }} />}
      {!searchFailed && results?.length === 0 && <p className="astra-social-muted">{t("No encontramos a nadie con «{query}».", { query: query.trim() })}</p>}
      {!searchFailed && results && results.length > 0 && <ul className="astra-people">{results.map(person => {
        const state = relation(person);
        const friend = accepted.find(f => f.id === person.id);
        return <li key={person.id} className="astra-person-row">
          {friend ? <button type="button" className="astra-person-main astra-pressable" onClick={() => onOpenFriend(friend)}>
            <PersonAvatar id={person.id} name={person.display_name} /><PersonName person={person} />
          </button> : <span className="astra-person-main"><PersonAvatar id={person.id} name={person.display_name} /><PersonName person={person} /></span>}
          <span className="astra-person-actions">
            {state === "accepted" && <span className="astra-person-tag">{t("Amigos")}</span>}
            {state === "outgoing" && <span className="astra-person-tag" data-muted="true">{t("Solicitud enviada")}</span>}
            {state === "incoming" && <button type="button" className="astra-sheet-primary astra-pressable" disabled={busy === person.id}
              onClick={() => void run(person.id, () => respondFriend(person.id, true), "Ahora son amigos")}>{t("Aceptar")}</button>}
            {state === "none" && <button type="button" className="astra-sheet-primary astra-pressable astra-person-add" disabled={busy === person.id}
              onClick={() => void add(person)}><AddFriendIcon />{t("Agregar")}</button>}
          </span>
        </li>;
      })}</ul>}
    </section>}

    <div className="astra-friends-tabs" role="tablist" aria-label={t("Amigos")}>
      <button type="button" role="tab" aria-selected={tab === "friends"} onClick={() => setTab("friends")}>{t("Amigos")} <b>{accepted.length}</b></button>
      <button type="button" role="tab" aria-selected={tab === "requests"} onClick={() => setTab("requests")}>
        {t("Solicitudes")} <b data-alert={incoming.length > 0 || undefined}>{incoming.length + outgoing.length}</b></button>
    </div>

    {status === "error" && <p className="astra-social-muted">{t("No pudimos cargar tus amigos.")} <button type="button" className="astra-text-button" onClick={() => void friendsStore.refresh()}>{t("Reintentar")}</button></p>}
    {(status === "loading" || status === "idle") && <div className="astra-skeleton" style={{ height: 62, borderRadius: 16 }} />}

    {status === "ready" && tab === "friends" && <section className="astra-friends-block" role="tabpanel" aria-label={t("Amigos")}>
      {accepted.length === 0 ? <div className="astra-friends-empty">
        <PersonAvatarPlaceholder />
        <strong>{t("Todavía no tienes amigos en Astra")}</strong>
        <p>{t("Búscalos arriba por su nombre o @usuario. Cuando acepten, verás lo que califican y comentan.")}</p>
      </div> : <>
        {accepted.length > 6 && <input className="astra-friends-filter" type="search" value={filter} onChange={event => setFilter(event.target.value)}
          placeholder={t("Filtrar tus amigos")} aria-label={t("Filtrar tus amigos")} />}
        <ul className="astra-people">{shown.map(friend => <li key={friend.id} className="astra-person-row">
          <button type="button" className="astra-person-main astra-pressable" onClick={() => onOpenFriend(friend)} aria-label={t("Ver el perfil de {name}", { name: friend.display_name })}>
            <PersonAvatar id={friend.id} name={friend.display_name} />
            <PersonName person={friend} detail={t(friend.rated === 1 ? "{count} título puntuado" : "{count} títulos puntuados", { count: friend.rated ?? 0 })} />
            <span className="astra-person-chevron" aria-hidden="true">›</span>
          </button>
        </li>)}</ul>
      </>}
    </section>}

    {status === "ready" && tab === "requests" && <section className="astra-friends-block" role="tabpanel" aria-label={t("Solicitudes")}>
      {incoming.length === 0 && outgoing.length === 0 && <p className="astra-social-muted">{t("No tienes solicitudes pendientes.")}</p>}
      {incoming.length > 0 && <>
        <h2 className="astra-friends-label">{t("Recibidas")}</h2>
        <ul className="astra-people">{incoming.map(friend => <li key={friend.id} className="astra-person-row">
          <span className="astra-person-main"><PersonAvatar id={friend.id} name={friend.display_name} /><PersonName person={friend} detail={t("Quiere ser tu amigo")} /></span>
          <span className="astra-person-actions">
            <button type="button" className="astra-sheet-primary astra-pressable" disabled={busy === friend.id} onClick={() => void run(friend.id, () => respondFriend(friend.id, true), "Ahora son amigos")}>{t("Aceptar")}</button>
            <button type="button" className="astra-sheet-secondary astra-pressable" disabled={busy === friend.id} onClick={() => void run(friend.id, () => respondFriend(friend.id, false), "Solicitud rechazada")}>{t("Rechazar")}</button>
          </span>
        </li>)}</ul>
      </>}
      {outgoing.length > 0 && <>
        <h2 className="astra-friends-label">{t("Enviadas")}</h2>
        <ul className="astra-people">{outgoing.map(friend => <li key={friend.id} className="astra-person-row">
          <span className="astra-person-main"><PersonAvatar id={friend.id} name={friend.display_name} /><PersonName person={friend} detail={t("Pendiente")} /></span>
          <span className="astra-person-actions">
            <button type="button" className="astra-sheet-secondary astra-pressable" disabled={busy === friend.id} onClick={() => void run(friend.id, () => removeFriend(friend.id), "Solicitud cancelada")}>{t("Cancelar")}</button>
          </span>
        </li>)}</ul>
      </>}
    </section>}
  </section>;
}

function PersonAvatarPlaceholder() {
  return <span className="astra-friends-empty-icon" aria-hidden="true"><AddFriendIcon /></span>;
}

function PersonName({ person, detail }: { person: { display_name: string; username: string }; detail?: string }) {
  return <span className="astra-person-name"><strong>{person.display_name}</strong><small>@{person.username}{detail ? ` · ${detail}` : ""}</small></span>;
}

const KINDS = [["all", "Todas"], ["movie", "Películas"], ["series", "Series"], ["anime", "Animes"]] as const;

export function FriendProfile({ friend, onBack }: { friend: Friend; onBack(): void }) {
  const { t, locale } = useT();
  const fmt = (value: number) => value.toLocaleString(locale, { maximumFractionDigits: 1, minimumFractionDigits: 1 });
  const { state } = usePersonalCollection();
  const [data, setData] = useState<FriendRatings | null>(null);
  const [failed, setFailed] = useState(false);
  const [kind, setKind] = useState<(typeof KINDS)[number][0]>("all");
  const [sort, setSort] = useState<"recent" | "score">("recent");
  const [confirming, setConfirming] = useState(false);
  const [detail, setDetail] = useState<CatalogTitle | null>(null);
  const { busy, notice, run } = useAction();
  useEffect(() => {
    let active = true;
    loadFriendRatings(friend.id).then(value => { if (active) setData(value); }).catch(() => { if (active) setFailed(true); });
    return () => { active = false; };
  }, [friend.id]);

  const titles = useMemo(() => data?.titles ?? [], [data]);
  const scored = titles.filter(entry => entry.score != null);
  const average = scored.length ? scored.reduce((sum, entry) => sum + (entry.score ?? 0), 0) / scored.length : null;
  const comments = titles.filter(entry => entry.review).length;
  // Coincidencias: títulos que ambos puntuaron, con la nota de cada uno.
  const shared = scored.map(entry => ({ entry, mine: titleAverage(state, entry.id) })).filter((pair): pair is { entry: FriendTitle; mine: number } => pair.mine != null);
  const filtered = titles.filter(entry => kind === "all" || entry.item.mediaType === kind)
    .sort((a, b) => sort === "score" ? (b.score ?? 0) - (a.score ?? 0) : String(b.updated_at ?? "").localeCompare(String(a.updated_at ?? "")));

  return <section className="astra-friend-profile" aria-labelledby="astra-friend-name">
    <div className="astra-friend-cover">
      <button type="button" className="astra-friend-back astra-pressable" onClick={onBack} aria-label={t("Volver a amigos")} title={t("Volver a amigos")}><BackIcon /></button>
    </div>
    <div className="astra-friend-identity">
      <span className="astra-friend-avatar"><PersonAvatar id={friend.id} name={friend.display_name} size={84} /></span>
      <h1 id="astra-friend-name" tabIndex={-1}>{friend.display_name}</h1>
      <p>@{friend.username}</p>
      <div className="astra-friend-stats">
        <div><b>{data ? scored.length : "—"}</b><span>{t("Puntuadas")}</span></div>
        <div><b>{average != null ? `★ ${fmt(average)}` : "—"}</b><span>{t("Nota media")}</span></div>
        <div><b>{data ? comments : "—"}</b><span>{t("Comentarios")}</span></div>
      </div>
      <div className="astra-friend-relation">
        {confirming ? <>
          <span>{t("¿Quitar a {name} de tus amigos?", { name: friend.display_name })}</span>
          <button type="button" className="astra-sheet-secondary astra-pressable" onClick={() => setConfirming(false)}>{t("Cancelar")}</button>
          <button type="button" className="astra-sheet-primary astra-pressable" disabled={busy === friend.id}
            onClick={async () => { if (await run(friend.id, () => removeFriend(friend.id), "Amistad eliminada")) onBack(); }}>{t("Quitar")}</button>
        </> : <button type="button" className="astra-sheet-secondary astra-pressable astra-friend-status" onClick={() => setConfirming(true)}>
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M20 6 9 17l-5-5" /></svg>
          {t("Amigos")}</button>}
      </div>
      <p className="astra-social-muted" aria-live="polite">{t(notice)}</p>
    </div>

    {failed && <p className="astra-social-muted">{t("No pudimos cargar sus notas.")}</p>}
    {!data && !failed && <div className="astra-skeleton" style={{ height: 160, borderRadius: 16 }} />}

    {data && shared.length > 0 && <section className="astra-friend-section" aria-labelledby="astra-friend-shared">
      <h2 id="astra-friend-shared">{t("En común")}</h2>
      <p className="astra-social-muted">{t(shared.length === 1 ? "{count} título que los dos puntuaron" : "{count} títulos que los dos puntuaron", { count: shared.length })}</p>
      <ul className="astra-friend-shared">{shared.slice(0, 12).map(({ entry, mine }) => <li key={entry.id}>
        <button type="button" className="astra-pressable" onClick={() => setDetail(entry.item)} aria-label={t("Ver ficha de {name}", { name: entry.item.name })}>
          <Poster item={entry.item} />
          <strong>{entry.item.name}</strong>
          <span className="astra-friend-compare"><span>{t("Tú")} <b>★ {fmt(mine)}</b></span><span>{friend.display_name.split(" ")[0]} <b>★ {fmt(entry.score ?? 0)}</b></span></span>
        </button>
      </li>)}</ul>
    </section>}

    {data && <section className="astra-friend-section" aria-labelledby="astra-friend-ratings">
      <div className="astra-friend-section-head">
        <h2 id="astra-friend-ratings">{t("Sus notas")}</h2>
        {titles.length > 0 && <select className="astra-select" value={sort} onChange={event => setSort(event.target.value as "recent" | "score")} aria-label={t("Ordenar por")}>
          <option value="recent">{t("Más recientes")}</option>
          <option value="score">{t("Nota: alta → baja")}</option>
        </select>}
      </div>
      {titles.length === 0 ? <p className="astra-social-muted">{t("Todavía no ha puntuado ni comentado nada.")}</p> : <>
        <div className="astra-friend-kinds" role="group" aria-label={t("Filtrar por tipo")}>
          {KINDS.map(([value, label]) => <button key={value} type="button" aria-pressed={kind === value} onClick={() => setKind(value)}>{t(label)}</button>)}
        </div>
        {filtered.length === 0 ? <p className="astra-social-muted">{t("No hay títulos de este tipo.")}</p>
          : <ul className="astra-friend-titles">{filtered.map(entry => <li key={entry.id}>
            <button type="button" className="astra-friend-title astra-pressable" onClick={() => setDetail(entry.item)} aria-label={t("Ver ficha de {name}", { name: entry.item.name })}>
              <Poster item={entry.item} />
              <span className="astra-friend-copy">
                <strong>{entry.item.name}</strong>
                <small>{[entry.item.year, t(entry.item.mediaType === "movie" ? "Película" : entry.item.mediaType === "series" ? "Serie" : "Anime")].filter(Boolean).join(" · ")}</small>
                {entry.score != null ? <span className="astra-social-stars"><StarRow value={entry.score} size={14} label={t("Nota de {name}: {score}", { name: friend.display_name, score: fmt(entry.score) })} /><span>{fmt(entry.score)}</span></span>
                  : <small>{t("Sin nota")}</small>}
                {entry.review && <span className="astra-social-review">“{entry.review}”</span>}
              </span>
            </button>
          </li>)}</ul>}
      </>}
    </section>}
    {detail && <TitleDetail item={detail} onClose={() => setDetail(null)} />}
  </section>;
}

function Poster({ item }: { item: CatalogTitle }) {
  return <span className="astra-friend-poster" aria-hidden="true">
    {item.posterUrl
      // eslint-disable-next-line @next/next/no-img-element
      ? <img src={posterSize(item.posterUrl, "w185")} alt="" loading="lazy" decoding="async" />
      : <span>{initials(item.name)}</span>}
  </span>;
}
