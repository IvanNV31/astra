"use client";
import { useEffect, useRef, useState } from "react";
import { CatalogSearchController } from "@/lib/catalog-search";
import { catalogTitleKey, requestCatalog, type CatalogTitle } from "@/lib/catalog-client";
import { getSupabaseClient } from "@/lib/supabase-client";
import { CatalogSearch } from "./catalog-search";
import { usePersonalCollection, PersonalFeedback } from "./personal-collection";
import { Modal } from "./ui";

export type DraftTitle = { id: string; item: CatalogTitle };
export function ListTitleSearch({ listId, draft = [], onDraft }: { listId?: string; draft?: DraftTitle[]; onDraft?: (titles: DraftTitle[]) => void }) {
  const { controller, state } = usePersonalCollection();
  const [search] = useState(() => new CatalogSearchController((request, signal) => requestCatalog(getSupabaseClient()!, request, signal)));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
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
      const result = await requestCatalog(getSupabaseClient()!, { action: "detail", provider: item.provider, mediaType: item.mediaType, id: item.externalId, language: "es-ES" }, requestAbort.signal);
      if (result.data.action !== "detail" || !result.data.registration) throw new Error("unavailable");
      if (listId) await controller.listItem(result.data.registration.id, listId, !wasSelected);
      else onDraft?.(wasSelected ? draft.filter(title => catalogTitleKey(title.item) !== catalogTitleKey(item)) : [...draft, { id: result.data.registration.id, item: result.data.item }]);
    } catch { if (!requestAbort.signal.aborted) setError("No pudimos seleccionar este título. Comprueba tu conexión e inténtalo de nuevo."); }
    finally { if (!requestAbort.signal.aborted) setBusy(false); if (abort.current === requestAbort) abort.current = null; }
  }
  return <>
    <p className="form-hint">{listId ? "Cada cambio se guarda en esta lista." : "La selección se guardará al crear la lista."}</p>
    {!listId && !!draft.length && <ul className="draft-titles" aria-label="Títulos seleccionados">{draft.map(title => <li key={title.id}><span>{title.item.name}</span><button type="button" className="text-button" disabled={busy} onClick={() => onDraft?.(draft.filter(row => row.id !== title.id))}>Quitar {title.item.name}</button></li>)}</ul>}
    {busy && <p role="status">Comprobando título…</p>}
    {error && <p role="alert">{error}</p>}
    <PersonalFeedback />
    <CatalogSearch controller={search} selection={{ choose: item => void choose(item), selected, busy: busy || state.busy || state.status !== "ready" }} />
  </>;
}
export function ListAccessDialog({ listId, onClose }: { listId: string; onClose: () => void }) {
  const { state, controller } = usePersonalCollection();
  const [username, setUsername] = useState("");
  const [role, setRole] = useState<"viewer" | "editor">("viewer");
  const [validation, setValidation] = useState("");
  const members = state.members.filter(member => member.list_id === listId);
  const disabled = state.busy || state.status !== "ready";
  const owns = state.lists.some(list => list.id === listId && list.owner_id === controller.userId);
  return <Modal title="Compartir y gestionar acceso" onClose={onClose}><div className="list-access">
    <p>Hasta 5 participantes activos, incluyéndote. Los invitados deben aceptar en Mis listas.</p>
    <p className="form-hint">Lectura permite consultar y puntuar personalmente. Edición también permite añadir y quitar títulos. Solo tú administras los accesos.</p>
    <PersonalFeedback />
    {owns ? <>
      <p>{1 + members.filter(member => member.status === "active").length} de 5 participantes activos</p>
      <form onSubmit={event => { event.preventDefault(); const handle = username.trim().replace(/^@/, "").toLowerCase();
        if (!/^[a-z0-9_]{3,20}$/.test(handle)) { setValidation("Escribe un @usuario válido de 3 a 20 letras, números o guion bajo."); return; }
        setValidation(""); void controller.invite(listId, handle, role).then(saved => { if (saved) setUsername(""); });
      }}>
        <label className="field">@usuario<input autoComplete="off" maxLength={21} value={username} onChange={event => setUsername(event.target.value)} required /></label>
        <label className="field">Acceso<select value={role} onChange={event => setRole(event.target.value as "viewer" | "editor")}><option value="viewer">Lectura</option><option value="editor">Edición</option></select></label>
        {validation && <p role="alert">{validation}</p>}
        <button className="button primary" disabled={disabled}>Enviar invitación</button>
      </form>
      <h3>Participantes e invitaciones</h3>
      {members.length ? <ul className="list-members">{members.map(member => <li key={member.user_id}>
        <strong>@{member.username}</strong><span>{member.status === "active" ? "Activo" : "Invitación pendiente"}</span>
        <label>Acceso de @{member.username}<select disabled={disabled} value={member.role} onChange={event => void controller.membership(listId, member.user_id, event.target.value as "viewer" | "editor")}><option value="viewer">Lectura</option><option value="editor">Edición</option></select></label>
        <button className="button" disabled={disabled} onClick={() => void controller.membership(listId, member.user_id, "remove")}>{member.status === "invited" ? "Cancelar invitación" : "Retirar acceso"} a @{member.username}</button>
      </li>)}</ul> : <p>Aún no has invitado a nadie.</p>}
    </> : <p>Esta lista ya no está disponible para administrar.</p>}
  </div></Modal>;
}
export function PendingInvitations() {
  const { controller, state } = usePersonalCollection();
  return <section className="section" aria-label="Invitaciones pendientes"><h2>Invitaciones pendientes ({state.invitations.length})</h2>
    {state.invitations.length ? <ul className="list-members">{state.invitations.map(invitation => <li key={invitation.list_id}>
      <strong>{invitation.name}</strong><span>De @{invitation.owner_username} · {invitation.role === "editor" ? "Edición" : "Lectura"}</span>
      <div className="detail-actions"><button className="button primary" disabled={state.busy} onClick={() => void controller.membership(invitation.list_id, controller.userId, "accept")}>Aceptar {invitation.name}</button>
        <button className="button" disabled={state.busy} onClick={() => void controller.membership(invitation.list_id, controller.userId, "remove")}>Rechazar {invitation.name}</button></div>
    </li>)}</ul> : <p className="form-hint">No tienes invitaciones pendientes.</p>}
  </section>;
}
