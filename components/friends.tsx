"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import { loadFriendRatings, loadFriends, removeFriend, requestFriend, respondFriend, SocialError, type Friend, type FriendRatings } from "@/lib/social";
import type { CatalogTitle } from "@/lib/catalog-client";
import { posterSize } from "@/lib/poster-size";
import { Modal } from "./ui";
import { StarRow } from "./star-row";
import { TitleDetail } from "./title-detail";
import { initials } from "./title-social";
import { useT } from "./i18n";

// AST-059: amigos en el perfil. Agregar por @usuario, responder solicitudes y ver lo que
// calificó y comentó cada amistad aceptada.
export function FriendsSection() {
  const { t } = useT();
  const [friends, setFriends] = useState<Friend[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [username, setUsername] = useState("");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [open, setOpen] = useState<Friend | null>(null);

  const refresh = useCallback(async () => {
    try { setFriends(await loadFriends()); setFailed(false); } catch { setFailed(true); }
  }, []);
  useEffect(() => {
    let active = true;
    loadFriends().then(value => { if (active) { setFriends(value); setFailed(false); } }).catch(() => { if (active) setFailed(true); });
    return () => { active = false; };
  }, []);

  const run = async (action: () => Promise<unknown>, done: string) => {
    setBusy(true); setNotice("");
    try { await action(); setNotice(done); await refresh(); }
    catch (error) { setNotice(error instanceof SocialError ? error.message : "Algo salió mal. Inténtalo de nuevo."); }
    finally { setBusy(false); }
  };
  const add = (event: FormEvent) => {
    event.preventDefault();
    const value = username.trim();
    if (!value) return;
    void run(async () => {
      const status = await requestFriend(value);
      setUsername("");
      return status;
    }, "Solicitud enviada");
  };

  const accepted = friends?.filter(friend => friend.status === "accepted") ?? [];
  const incoming = friends?.filter(friend => friend.status === "incoming") ?? [];
  const outgoing = friends?.filter(friend => friend.status === "outgoing") ?? [];

  return <section className="astra-friends" aria-labelledby="astra-friends-heading">
    <div className="astra-friends-head">
      <h2 id="astra-friends-heading">{t("Amigos")}</h2>
      {accepted.length > 0 && <span>{accepted.length}</span>}
    </div>
    <form className="astra-friends-add" onSubmit={add}>
      <label className="sr-only" htmlFor="astra-friend-username">{t("@usuario de tu amigo")}</label>
      <input id="astra-friend-username" value={username} onChange={event => setUsername(event.target.value)} placeholder={t("@usuario de tu amigo")}
        autoCapitalize="none" autoCorrect="off" spellCheck={false} maxLength={21} />
      <button type="submit" className="astra-sheet-primary astra-pressable" disabled={busy || !username.trim()}>{t("Agregar")}</button>
    </form>
    <p className="astra-social-muted" aria-live="polite">{t(notice)}</p>

    {failed && <p className="astra-social-muted">{t("No pudimos cargar tus amigos.")} <button type="button" className="astra-text-button" onClick={() => void refresh()}>{t("Reintentar")}</button></p>}
    {!friends && !failed && <div className="astra-skeleton" style={{ height: 56, borderRadius: 14 }} />}

    {incoming.length > 0 && <>
      <h3>{t("Solicitudes recibidas")}</h3>
      <ul className="astra-friends-list">{incoming.map(friend => <li key={friend.id}>
        <Person friend={friend} />
        <div className="astra-friends-buttons">
          <button type="button" className="astra-sheet-primary astra-pressable" disabled={busy} onClick={() => void run(() => respondFriend(friend.id, true), "Ahora son amigos")}>{t("Aceptar")}</button>
          <button type="button" className="astra-sheet-secondary astra-pressable" disabled={busy} onClick={() => void run(() => respondFriend(friend.id, false), "Solicitud rechazada")}>{t("Rechazar")}</button>
        </div>
      </li>)}</ul>
    </>}

    {friends && accepted.length === 0 && incoming.length === 0 && <p className="astra-social-muted">{t("Agrega a tus amigos por su @usuario para ver lo que califican y comentan.")}</p>}
    {accepted.length > 0 && <ul className="astra-friends-list">{accepted.map(friend => <li key={friend.id}>
      <button type="button" className="astra-friends-open astra-pressable" onClick={() => setOpen(friend)} aria-label={t("Ver las notas de {name}", { name: friend.display_name })}>
        <Person friend={friend} detail={t(friend.rated === 1 ? "{count} título puntuado" : "{count} títulos puntuados", { count: friend.rated ?? 0 })} />
        <span aria-hidden="true" className="astra-friends-chevron">›</span>
      </button>
    </li>)}</ul>}

    {outgoing.length > 0 && <>
      <h3>{t("Solicitudes enviadas")}</h3>
      <ul className="astra-friends-list">{outgoing.map(friend => <li key={friend.id}>
        <Person friend={friend} detail={t("Pendiente")} />
        <button type="button" className="astra-sheet-secondary astra-pressable" disabled={busy} onClick={() => void run(() => removeFriend(friend.id), "Solicitud cancelada")}>{t("Cancelar")}</button>
      </li>)}</ul>
    </>}

    {open && <FriendRatingsDialog friend={open} onClose={() => setOpen(null)}
      onRemoved={() => { setOpen(null); void run(() => removeFriend(open.id), "Amistad eliminada"); }} />}
  </section>;
}

function Person({ friend, detail }: { friend: Pick<Friend, "display_name" | "username">; detail?: string }) {
  return <span className="astra-friends-person">
    <span className="astra-social-avatar" aria-hidden="true">{initials(friend.display_name)}</span>
    <span className="astra-friends-name"><strong>{friend.display_name}</strong><small>@{friend.username}{detail ? ` · ${detail}` : ""}</small></span>
  </span>;
}

function FriendRatingsDialog({ friend, onClose, onRemoved }: { friend: Friend; onClose(): void; onRemoved(): void }) {
  const { t, locale } = useT();
  const fmt = (value: number) => value.toLocaleString(locale, { maximumFractionDigits: 1, minimumFractionDigits: 1 });
  const [data, setData] = useState<FriendRatings | null>(null);
  const [failed, setFailed] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [detail, setDetail] = useState<CatalogTitle | null>(null);
  useEffect(() => {
    let active = true;
    loadFriendRatings(friend.id).then(value => { if (active) setData(value); }).catch(() => { if (active) setFailed(true); });
    return () => { active = false; };
  }, [friend.id]);

  return <Modal title={t("Notas de {name}", { name: friend.display_name })} onClose={onClose} wide>
    {failed && <p className="astra-social-muted">{t("No pudimos cargar sus notas.")}</p>}
    {!data && !failed && <div className="astra-skeleton" style={{ height: 120, borderRadius: 14 }} />}
    {data && data.titles.length === 0 && <p className="astra-social-muted">{t("Todavía no ha puntuado ni comentado nada.")}</p>}
    {data && data.titles.length > 0 && <ul className="astra-friend-titles">{data.titles.map(entry => <li key={entry.id}>
      <button type="button" className="astra-friend-title astra-pressable" onClick={() => setDetail(entry.item)} aria-label={t("Ver ficha de {name}", { name: entry.item.name })}>
        <span className="astra-friend-poster" aria-hidden="true">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {entry.item.posterUrl ? <img src={posterSize(entry.item.posterUrl, "w185")} alt="" loading="lazy" decoding="async" /> : <span>{initials(entry.item.name)}</span>}
        </span>
        <span className="astra-friend-copy">
          <strong>{entry.item.name}</strong>
          {entry.score != null ? <span className="astra-social-stars"><StarRow value={entry.score} size={14} label={t("Nota de {name}: {score}", { name: friend.display_name, score: fmt(entry.score) })} /><span>{fmt(entry.score)}</span></span>
            : <small>{t("Sin nota")}</small>}
          {entry.review && <span className="astra-social-review">{entry.review}</span>}
        </span>
      </button>
    </li>)}</ul>}
    <div className="astra-friend-footer">
      {confirming ? <>
        <span>{t("¿Quitar a {name} de tus amigos?", { name: friend.display_name })}</span>
        <button type="button" className="astra-sheet-secondary astra-pressable" onClick={() => setConfirming(false)}>{t("Cancelar")}</button>
        <button type="button" className="astra-sheet-primary astra-pressable" onClick={onRemoved}>{t("Quitar")}</button>
      </> : <button type="button" className="astra-sheet-secondary astra-pressable" onClick={() => setConfirming(true)}>{t("Quitar amigo")}</button>}
    </div>
    {detail && <TitleDetail item={detail} onClose={() => setDetail(null)} />}
  </Modal>;
}
