"use client";
import { useEffect, useRef, useState } from "react";
import { CatalogSearchController } from "@/lib/catalog-search";
import { catalogTitleKey, requestCatalog, type CatalogTitle } from "@/lib/catalog-client";
import { getSupabaseClient } from "@/lib/supabase-client";
import { CatalogSearch } from "./catalog-search";
import { usePersonalCollection, PersonalFeedback } from "./personal-collection";
import { Modal } from "./ui";
import { useT } from "./i18n";
import { catalogLanguageNow } from "@/lib/device-preferences";

export type DraftTitle = { id: string; item: CatalogTitle };
export function ListTitleSearch({ listId, draft = [], onDraft }: { listId?: string; draft?: DraftTitle[]; onDraft?: (titles: DraftTitle[]) => void }) {
  const { controller, state } = usePersonalCollection();
  const [search] = useState(() => new CatalogSearchController((request, signal) => requestCatalog(getSupabaseClient()!, { ...request, language: catalogLanguageNow() }, signal)));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const { t, catalogLanguage } = useT();
  const abort = useRef<AbortController | null>(null);
  useEffect(() => () => { search.dispose(); abort.current?.abort(); }, [search]);
  const selected = (item: CatalogTitle) => listId ? state.items.some(row => row.list_id === listId && state.titles.some(title => title.id === row.title_id && catalogTitleKey(title) === catalogTitleKey(item)))
    : draft.some(title => catalogTitleKey(title.item) === catalogTitleKey(item));
  async function choose(item: CatalogTitle) {
    if (abort.current || busy || state.busy || state.status !== "ready") return;
    const wasSelected = selected(item);
    const requestAbort = abort.current = new AbortController();
    setBusy(true); setError("");
    try {
      const result = await requestCatalog(getSupabaseClient()!, { action: "detail", provider: item.provider, mediaType: item.mediaType, id: item.externalId, language: catalogLanguage }, requestAbort.signal);
      if (result.data.action !== "detail" || !result.data.registration) throw new Error("unavailable");
      controller.remember({ ...result.data.item, id: result.data.registration.id, ratingMode: result.data.registration.ratingMode });
      if (listId) await controller.listItem(result.data.registration.id, listId, !wasSelected);
      else onDraft?.(wasSelected ? draft.filter(title => catalogTitleKey(title.item) !== catalogTitleKey(item)) : [...draft, { id: result.data.registration.id, item: result.data.item }]);
    } catch { if (!requestAbort.signal.aborted) setError("No pudimos seleccionar este título. Comprueba tu conexión e inténtalo de nuevo."); }
    finally { if (!requestAbort.signal.aborted) setBusy(false); if (abort.current === requestAbort) abort.current = null; }
  }
  return <>
    <p className="astra-sheet-sub">{t(listId ? "Cada cambio se guarda en esta lista." : "La selección se guardará al crear la lista.")}</p>
    {!listId && !!draft.length && <ul className="draft-titles" aria-label={t("Títulos seleccionados")}>{draft.map(title => <li key={title.id}><span>{title.item.name}</span><button type="button" className="astra-sheet-link" disabled={busy} onClick={() => onDraft?.(draft.filter(row => row.id !== title.id))}>{t("Quitar {name}", { name: title.item.name })}</button></li>)}</ul>}
    {busy && <p className="personal-notice" role="status">{t("Comprobando título…")}</p>}
    {error && <div className="catalog-errors"><p role="alert">{t(error)}</p></div>}
    <PersonalFeedback />
    <CatalogSearch controller={search} selection={{ choose: item => void choose(item), selected, busy: busy || state.busy || state.status !== "ready" }} />
  </>;
}
export function ListAccessDialog({ listId, onClose }: { listId: string; onClose: () => void }) {
  const { state, controller } = usePersonalCollection();
  const [username, setUsername] = useState("");
  const [role, setRole] = useState<"viewer" | "editor">("viewer");
  const [validation, setValidation] = useState("");
  const { t } = useT();
  const members = state.members.filter(member => member.list_id === listId);
  const disabled = state.busy || state.status !== "ready";
  const owns = state.lists.some(list => list.id === listId && list.owner_id === controller.userId);
  return <Modal title={t("Compartir y gestionar acceso")} onClose={onClose}><div className="list-access">
    <p className="astra-sheet-sub">{t("Hasta 5 participantes activos, incluyéndote. Los invitados deben aceptar en Tus listas.")}</p>
    <p className="astra-sheet-hint">{t("Lectura permite consultar y puntuar personalmente. Edición también permite añadir y quitar títulos. Solo tú administras los accesos.")}</p>
    <PersonalFeedback />
    {owns ? <>
      <div className="astra-sheet-label">{t("{count} de 5 participantes activos", { count: 1 + members.filter(member => member.status === "active").length })}</div>
      <form onSubmit={event => { event.preventDefault(); const handle = username.trim().replace(/^@/, "").toLowerCase();
        if (!/^[a-z0-9_]{3,20}$/.test(handle)) { setValidation("Escribe un @usuario válido de 3 a 20 letras, números o guion bajo."); return; }
        setValidation(""); void controller.invite(listId, handle, role).then(saved => { if (saved) setUsername(""); });
      }}>
        <label className="astra-sheet-field">{t("@usuario")}<input autoComplete="off" maxLength={21} value={username} onChange={event => setUsername(event.target.value)} required /></label>
        <label className="astra-sheet-field">{t("Acceso")}<select value={role} onChange={event => setRole(event.target.value as "viewer" | "editor")}><option value="viewer">{t("Lectura")}</option><option value="editor">{t("Edición")}</option></select></label>
        {validation && <p role="alert" className="astra-sheet-error">{t(validation)}</p>}
        <button className="astra-sheet-primary astra-pressable" disabled={disabled}>{t("Enviar invitación")}</button>
      </form>
      <div className="astra-sheet-label">{t("Participantes e invitaciones")}</div>
      {members.length ? <ul className="list-members">{members.map(member => <li key={member.user_id}>
        <strong>@{member.username}</strong><span>{t(member.status === "active" ? "Activo" : "Invitación pendiente")}</span>
        <label className="astra-sheet-field">{t("Acceso de @{username}", { username: member.username })}<select disabled={disabled} value={member.role} onChange={event => void controller.membership(listId, member.user_id, event.target.value as "viewer" | "editor")}><option value="viewer">{t("Lectura")}</option><option value="editor">{t("Edición")}</option></select></label>
        <button type="button" className="astra-sheet-secondary astra-pressable" disabled={disabled} onClick={() => void controller.membership(listId, member.user_id, "remove")}>{t(member.status === "invited" ? "Cancelar invitación a @{username}" : "Retirar acceso a @{username}", { username: member.username })}</button>
      </li>)}</ul> : <p className="astra-sheet-sub">{t("Aún no has invitado a nadie.")}</p>}
    </> : <p className="astra-sheet-sub">{t("Esta lista ya no está disponible para administrar.")}</p>}
  </div></Modal>;
}
export function PendingInvitations() {
  const { controller, state } = usePersonalCollection();
  const { t } = useT();
  if (!state.invitations.length) return null;
  return <section className="astra-invitations" aria-label={t("Invitaciones pendientes")}>
    <h2>{t("Invitaciones pendientes ({count})", { count: state.invitations.length })}</h2>
    <ul>{state.invitations.map(invitation => <li key={invitation.list_id}>
      <span className="astra-invitation-art" aria-hidden="true">{Array.from(invitation.name.trim())[0]?.toLocaleUpperCase()}</span>
      <span className="astra-invitation-info"><strong>{invitation.name}</strong><small>{t("De @{username}", { username: invitation.owner_username })} · {t(invitation.role === "editor" ? "Edición" : "Lectura")}</small></span>
      <span className="astra-invitation-actions">
        <button type="button" className="astra-sheet-primary astra-pressable" disabled={state.busy} aria-label={t("Aceptar {name}", { name: invitation.name })}
          onClick={() => void controller.membership(invitation.list_id, controller.userId, "accept")}>{t("Aceptar")}</button>
        <button type="button" className="astra-sheet-secondary astra-pressable" disabled={state.busy} aria-label={t("Rechazar {name}", { name: invitation.name })}
          onClick={() => void controller.membership(invitation.list_id, controller.userId, "remove")}>{t("Rechazar")}</button>
      </span>
    </li>)}</ul>
  </section>;
}
