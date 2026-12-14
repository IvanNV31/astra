"use client";

import { useState } from "react";
import { eventLabel } from "@/lib/release-calendar";
import { useT } from "./i18n";
import { usePersonalCollection, useReleaseAgenda } from "./personal-collection";
import { Modal, PosterFill } from "./ui";

// AST-058 · Centro de avisos: estrenos y episodios de hoy y mañana de los títulos seguidos
// e invitaciones pendientes a listas. Funciona sin push; el push usa los mismos criterios.
const isoDay = (date: Date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;

export function NotificationBell({ navigate }: { navigate: (view: string) => void }) {
  const { t } = useT();
  const { state } = usePersonalCollection();
  const { agenda } = useReleaseAgenda();
  const [open, setOpen] = useState(false);
  const now = new Date();
  const today = isoDay(now), tomorrow = isoDay(new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1));
  const sections = [
    { label: "Hoy", entries: agenda.byDay.get(today) ?? [] },
    { label: "Mañana", entries: agenda.byDay.get(tomorrow) ?? [] },
  ].filter(section => section.entries.length);
  const count = sections.reduce((total, section) => total + section.entries.length, 0) + state.invitations.length;
  const label = count ? t("Avisos ({count})", { count }) : t("Avisos");
  return <>
    <button type="button" className="astra-pressable astra-icon-btn astra-bell" aria-label={label} title={label} onClick={() => setOpen(true)}>
      <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9" /><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0" /></svg>
      {count > 0 && <span className="astra-bell-dot" aria-hidden="true">{count > 9 ? "9+" : count}</span>}
    </button>
    {open && <Modal title={t("Avisos")} onClose={() => setOpen(false)}>
      <div className="astra-inbox">
        {!count && <p className="astra-sheet-sub">{t("No hay estrenos hoy ni mañana en lo que sigues, ni invitaciones pendientes.")}</p>}
        {state.invitations.length > 0 && <section>
          <h3>{t("Invitaciones a listas")}</h3>
          <ul>{state.invitations.map(invitation => <li key={invitation.list_id}>
            <button type="button" className="astra-inbox-item astra-pressable" onClick={() => { setOpen(false); navigate("listas"); }}>
              <span className="astra-inbox-art" aria-hidden="true" />
              <span><strong>{invitation.name}</strong><small>{t("De @{username}", { username: invitation.owner_username })}</small></span>
            </button>
          </li>)}</ul>
        </section>}
        {sections.map(section => <section key={section.label}>
          <h3>{t(section.label)}</h3>
          <ul>{section.entries.map(entry => <li key={entry.key}>
            <button type="button" className="astra-inbox-item astra-pressable" onClick={() => { setOpen(false); navigate("calendario"); }}>
              <span className="astra-inbox-art" aria-hidden="true"><PosterFill url={entry.title.posterUrl} title={entry.title.name} /></span>
              <span><strong>{entry.title.name}</strong><small>{eventLabel(entry.event, entry.title.mediaType, t)}{entry.time ? ` · ${entry.time}` : ""}</small></span>
            </button>
          </li>)}</ul>
        </section>)}
        <button type="button" className="astra-sheet-secondary astra-pressable" onClick={() => { setOpen(false); navigate("configuracion/notificaciones"); }}>
          {t("Configurar notificaciones")}</button>
      </div>
    </Modal>}
  </>;
}
