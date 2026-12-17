"use client";

import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore, type CSSProperties } from "react";
import { createPortal } from "react-dom";
import { eventLabel } from "@/lib/release-calendar";
import { useT } from "./i18n";
import { usePersonalCollection, useReleaseAgenda } from "./personal-collection";
import { PosterFill } from "./ui";
import { usePushRefresh } from "./notification-preferences";

// AST-058 · Centro de avisos como en Astra original: pantalla completa con atrás, grupos con
// contador, invitaciones que se aceptan ahí mismo y una campana que solo cuenta lo no visto.
// Funciona sin push; el push usa los mismos criterios (estrenos de hoy e invitaciones).
const SEEN_KEY = "astra-notifications-seen-v1";
const isoDay = (date: Date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;

let seenCache: string | null = null;
const seenListeners = new Set<() => void>();
function readSeen() {
  if (seenCache === null) { try { seenCache = window.localStorage.getItem(SEEN_KEY) ?? "[]"; } catch { seenCache = "[]"; } }
  return seenCache;
}
function markSeen(keys: string[]) {
  // Solo se guardan las claves vigentes, así la lista no crece con el tiempo.
  const next = JSON.stringify(keys);
  if (next === seenCache) return;
  seenCache = next;
  try { window.localStorage.setItem(SEEN_KEY, next); } catch { /* almacenamiento no disponible: dura la sesión */ }
  seenListeners.forEach(listener => listener());
}
const subscribeSeen = (listener: () => void) => { seenListeners.add(listener); return () => { seenListeners.delete(listener); }; };
function parseSeen(raw: string) {
  try { const value: unknown = JSON.parse(raw); return new Set(Array.isArray(value) ? value.filter((key): key is string => typeof key === "string") : []); }
  catch { return new Set<string>(); }
}

type Agenda = ReturnType<typeof useReleaseAgenda>["agenda"];
type Releases = { label: string; entries: NonNullable<ReturnType<Agenda["byDay"]["get"]>> }[];

export function NotificationBell({ navigate }: { navigate: (view: string) => void }) {
  const { t } = useT();
  const { controller, state } = usePersonalCollection();
  const { agenda } = useReleaseAgenda();
  // Mantiene al día la suscripción push del dispositivo (idioma, zona, horarios y clave).
  usePushRefresh(!!controller.userId);
  const [open, setOpen] = useState(false);
  const bell = useRef<HTMLButtonElement>(null);
  const seen = parseSeen(useSyncExternalStore(subscribeSeen, readSeen, () => "[]"));
  const now = new Date();
  const today = isoDay(now), tomorrow = isoDay(new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1));
  const releases: Releases = [
    { label: "Hoy", entries: agenda.byDay.get(today) ?? [] },
    { label: "Mañana", entries: agenda.byDay.get(tomorrow) ?? [] },
  ];
  const keys = [...state.invitations.map(invitation => `invitation:${invitation.list_id}`), ...releases.flatMap(group => group.entries.map(entry => `release:${entry.key}`))];
  const unread = keys.filter(key => !seen.has(key)).length;
  const label = unread ? `${t("Notificaciones")} · ${t("{count} sin ver", { count: unread })}` : t("Notificaciones");

  // Lo que llega con el centro abierto ya se está viendo.
  const keysKey = keys.join("|");
  useEffect(() => { if (open) markSeen(keysKey ? keysKey.split("|") : []); }, [open, keysKey]);

  // Las invitaciones ya llegan en vivo (Realtime) y al volver a la app; al abrir el centro se comprueba otra vez.
  const show = () => { setOpen(true); void controller.refreshIfReady(); };
  const close = () => setOpen(false);
  const go = (view: string) => { setOpen(false); navigate(view); };

  return <>
    <button ref={bell} type="button" className="astra-pressable astra-icon-btn astra-bell" aria-label={label} title={label} aria-haspopup="dialog" aria-expanded={open}
      onClick={() => open ? close() : show()}>
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9" /><path d="M13.73 21a2 2 0 0 1-3.46 0" /></svg>
      {unread > 0 && <span className="astra-bell-dot" aria-hidden="true">{unread > 9 ? "9+" : unread}</span>}
    </button>
    {open && createPortal(<NotificationScreen onClose={close} onNavigate={go} releases={releases} pending={agenda.pending > 0 || state.status === "loading"} />, document.body)}
  </>;
}

function NotificationScreen({ onClose, onNavigate, releases, pending }: { onClose(): void; onNavigate(view: string): void; releases: Releases; pending: boolean }) {
  const { t } = useT();
  const { controller, state } = usePersonalCollection();
  const back = useRef<HTMLButtonElement>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const [answering, setAnswering] = useState<string | null>(null);
  const releaseCount = releases.reduce((total, group) => total + group.entries.length, 0);
  const closeRef = useRef(onClose);
  useEffect(() => { closeRef.current = onClose; });

  useLayoutEffect(() => {
    const modal = dialog.current;
    const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    modal?.showModal();
    back.current?.focus();
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      modal?.close(); document.body.style.overflow = previous;
      queueMicrotask(() => { if (opener?.isConnected) opener.focus(); });
    };
  }, []);

  const respond = async (listId: string, accept: boolean) => {
    setAnswering(listId);
    await controller.membership(listId, controller.userId, accept ? "accept" : "remove");
    setAnswering(null);
  };

  return <dialog ref={dialog} className="astra-notify-screen" aria-labelledby="notifications-title"
    onCancel={event => { event.preventDefault(); closeRef.current(); }}
    // En PC es un panel lateral: un clic fuera (en el fondo) lo cierra.
    onClick={event => { if (event.target === event.currentTarget) closeRef.current(); }}
    onKeyDown={event => {
      if (event.key !== "Tab") return;
      const controls = Array.from(event.currentTarget.querySelectorAll<HTMLElement>("button,a[href],input,select,textarea,[tabindex]"))
        .filter(node => node.tabIndex >= 0 && !node.matches(":disabled") && node.getClientRects().length > 0);
      const active = document.activeElement;
      if (!controls.length) { event.preventDefault(); event.currentTarget.focus(); }
      else if (event.shiftKey && (active === controls[0] || !controls.includes(active as HTMLElement))) {
        event.preventDefault(); controls.at(-1)?.focus();
      } else if (!event.shiftKey && active === controls.at(-1)) {
        event.preventDefault(); controls[0].focus();
      }
    }}>
    <section className="astra-notify-content">
      <header className="astra-notify-header">
        <button ref={back} type="button" className="astra-notify-back astra-pressable" onClick={onClose} aria-label={t("Volver")}>
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m15 18-6-6 6-6" /></svg>
        </button>
        <div>
          <h2 id="notifications-title" className="astra-screen-title">{t("Notificaciones")}</h2>
          <p>{t("Invitaciones y estrenos de lo que sigues, en un solo lugar.")}</p>
        </div>
      </header>

      <div className="astra-notify-body">
        {state.error && <p role="alert" className="astra-notify-error">{t(state.error)}</p>}

        <section className="astra-notify-group" aria-labelledby="notify-invitations">
          <div className="astra-notify-heading"><h3 id="notify-invitations">{t("Invitaciones a listas")}</h3><span>{state.invitations.length}</span></div>
          {state.status === "loading" ? <NotifyLoading />
            : !state.invitations.length ? <p className="astra-notify-empty">{t("No tienes invitaciones pendientes a listas.")}</p>
            : state.invitations.map(invitation => <article key={invitation.list_id} className="astra-notify-invite">
              <span className="astra-invitation-art" aria-hidden="true">{Array.from(invitation.name.trim())[0]?.toLocaleUpperCase()}</span>
              <div className="astra-notify-invite-text">
                <strong>@{invitation.owner_username}</strong>
                <span>{t("te invitó a «{name}».", { name: invitation.name })}</span>
                <em>{t(invitation.role === "editor" ? "Edición" : "Lectura")}</em>
              </div>
              <div className="astra-notify-actions">
                <button type="button" className="astra-notify-decline astra-pressable" disabled={answering !== null || state.busy}
                  aria-label={t("Rechazar {name}", { name: invitation.name })} onClick={() => void respond(invitation.list_id, false)}>{t("Rechazar")}</button>
                <button type="button" className="astra-notify-accept astra-pressable" disabled={answering !== null || state.busy} aria-busy={answering === invitation.list_id}
                  aria-label={t("Aceptar {name}", { name: invitation.name })} onClick={() => void respond(invitation.list_id, true)}>
                  {answering === invitation.list_id && <span className="astra-spinner" style={{ "--spinner-size": "14px" } as CSSProperties} aria-hidden="true" />}{t("Aceptar")}</button>
              </div>
            </article>)}
        </section>

        <section className="astra-notify-group" aria-labelledby="notify-releases">
          <div className="astra-notify-heading"><h3 id="notify-releases">{t("Estrenos de hoy y mañana")}</h3><span>{releaseCount}</span></div>
          {releaseCount === 0 && pending ? <NotifyLoading />
            : releaseCount === 0 ? <p className="astra-notify-empty">{t("No hay estrenos hoy ni mañana en lo que sigues.")}</p>
            : releases.filter(group => group.entries.length).map(group => <div key={group.label} className="astra-notify-day">
              <h4>{t(group.label)}</h4>
              {group.entries.map(entry => <button key={entry.key} type="button" className="astra-notify-row astra-pressable" onClick={() => onNavigate("calendario")}>
                <span className="astra-inbox-art" aria-hidden="true"><PosterFill url={entry.title.posterUrl} title={entry.title.name} size="w185" /></span>
                <span><strong>{entry.title.name}</strong><small>{eventLabel(entry.event, entry.title.mediaType, t)}{entry.time ? ` · ${entry.time}` : ""}</small></span>
              </button>)}
            </div>)}
        </section>

        <button type="button" className="astra-sheet-secondary astra-pressable" onClick={() => onNavigate("configuracion/notificaciones")}>{t("Configurar notificaciones")}</button>
      </div>
    </section>
  </dialog>;
}

function NotifyLoading() {
  const { t } = useT();
  return <div className="astra-loading-block" style={{ padding: "12px 0" }}>
    <span className="astra-spinner" role="status" aria-label={t("Cargando…")} style={{ "--spinner-size": "18px" } as CSSProperties} /></div>;
}
