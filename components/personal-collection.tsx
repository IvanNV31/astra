"use client";
import { createContext, useContext, useEffect, useMemo, useState, useSyncExternalStore, type ReactNode, type FormEvent } from "react";
import { getSupabaseClient } from "@/lib/supabase-client";
import { requestCatalog, CatalogRequestError } from "@/lib/catalog-client";
import { buildAgenda, ReleaseScheduleLoader } from "@/lib/release-calendar";
import { PersonalCollectionController, titleAverage, listValues, selectPersonalTitles, type PersonalTitle } from "@/lib/personal-collection";
import { CatalogInformation } from "./catalog-search";
import { CoverArt, DEFAULT_COVER, ListDetail, ListsHub, useListCovers } from "./lists-screen";
import { TitleCardScreen } from "./title-card-grid";
import { BackButton, EmptyState, LoadingState, Modal } from "./ui";
import { Check, X } from "lucide-react";
import { createPortal } from "react-dom";
import { HomeDashboard } from "./home-dashboard";
import { ListAccessDialog, ListTitleSearch, PendingInvitations, type DraftTitle } from "./list-tools";
import { useT } from "./i18n";
import { catalogLanguageNow } from "@/lib/device-preferences";

const PersonalContext = createContext<PersonalCollectionController | null>(null);
const ScheduleContext = createContext<ReleaseScheduleLoader | null>(null);
export function PersonalCollectionProvider({ userId, children }: { userId: string; children: ReactNode }) {
  const [controller] = useState(() => new PersonalCollectionController(userId, getSupabaseClient()!));
  // Los horarios se cargan una vez por cuenta y se comparten entre el calendario y el panel lateral.
  const [schedules] = useState(() => new ReleaseScheduleLoader((request, signal) => {
    const client = getSupabaseClient();
    return client ? requestCatalog(client, request, signal) : Promise.reject(new CatalogRequestError());
  }, 3, catalogLanguageNow));
  useEffect(() => { void controller.refresh(); return () => controller.dispose(); }, [controller]);
  useEffect(() => () => schedules.dispose(), [schedules]);
  useEffect(() => {
    const client = getSupabaseClient();
    if (!client) return;
    let active = true, timer: ReturnType<typeof setTimeout> | null = null;
    const changed = () => {
      if (!active) return;
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => { if (active) void controller.refreshIfReady(); }, 150);
    };
    const channel = client.channel("collection:" + userId + ":" + crypto.randomUUID(), { config: { postgres_changes_options: { wait: true } } })
      .on("postgres_changes", { event: "*", schema: "public", table: "list_updates" }, changed)
      .subscribe(status => { if (status === "SUBSCRIBED") changed(); });
    const visible = () => { if (document.visibilityState === "visible") changed(); };
    // Revoked access and new invitations may suppress an RLS-filtered invalidation.
    const poll = setInterval(() => {
      if (document.visibilityState === "visible" && /^#lista(?:s|\/)/.test(window.location.hash)) changed();
    }, 5000);
    window.addEventListener("online", changed); window.addEventListener("focus", changed);
    document.addEventListener("visibilitychange", visible);
    return () => {
      active = false; if (timer) clearTimeout(timer); clearInterval(poll);
      void client.removeChannel(channel);
      window.removeEventListener("online", changed); window.removeEventListener("focus", changed);
      document.removeEventListener("visibilitychange", visible);
    };
  }, [controller, userId]);
  return <PersonalContext.Provider value={controller}><ScheduleContext.Provider value={schedules}>{children}</ScheduleContext.Provider></PersonalContext.Provider>;
}
/** Agenda de episodios y estrenos reales de los títulos que sigue esta cuenta (AST-044). */
export function useReleaseAgenda() {
  const { state } = usePersonalCollection();
  const loader = useContext(ScheduleContext);
  if (!loader) throw new Error("Release agenda requires a verified account");
  const schedules = useSyncExternalStore(loader.subscribe, loader.getSnapshot, loader.getSnapshot);
  const timeZone = useMemo(() => Intl.DateTimeFormat().resolvedOptions().timeZone, []);
  const following = followedTitles(state);
  const followed = state.titles.filter(title => following.has(title.id));
  const followedKey = followed.map(title => title.id).sort().join(",");
  // eslint-disable-next-line react-hooks/exhaustive-deps -- followedKey captures the set of followed titles.
  useEffect(() => { loader.ensure(followed); }, [loader, followedKey]);
  return { state, following, followed, timeZone, loader, agenda: buildAgenda(followed, schedules, timeZone) };
}
export function usePersonalCollection() {
  const controller = useContext(PersonalContext);
  if (!controller) throw new Error("Personal collection requires a verified account");
  const state = useSyncExternalStore(controller.subscribe, controller.getSnapshot, controller.getSnapshot);
  return { controller, state };
}
export function PersonalFeedback() {
  const { controller, state } = usePersonalCollection();
  const { t } = useT();
  return state.error ? <div className="catalog-errors"><p role="alert">{t(state.error)}</p>{state.status === "error" && <button type="button" disabled={state.busy} onClick={() => void controller.refresh()}>{t("Reintentar colección")}</button>}</div> : null;
}
// Un formulario puede cerrarse al guardar o abrir otra hoja mientras el aviso sigue activo.
// Seguir el diálogo actual evita dejar el aviso dentro de un nodo cerrado o desmontado.
function noticeHost() {
  const dialogs = document.querySelectorAll<HTMLDialogElement>("dialog[open]");
  return dialogs[dialogs.length - 1] ?? document.body;
}
function subscribeNoticeHost(notify: () => void) {
  const observer = new MutationObserver(notify);
  observer.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ["open"] });
  return () => observer.disconnect();
}
const serverNoticeHost = () => null;
/** Aviso de éxito único para toda la app; desaparece a los 3 s, como el toast de Astra original. */
export function PersonalNoticeToast() {
  const { controller, state } = usePersonalCollection();
  const { t } = useT();
  const notice = state.notice;
  const host = useSyncExternalStore(subscribeNoticeHost, noticeHost, serverNoticeHost);
  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => controller.dismissNotice(notice), 3000);
    return () => clearTimeout(timer);
  }, [controller, notice]);
  if (!notice || !host) return null;
  return createPortal(<div className="toast astra-notice-toast" role="status"><Check size={16} aria-hidden="true" /><span>{t(notice)}</span>
    <button type="button" onClick={() => controller.dismissNotice()} aria-label={t("Cerrar aviso")}><X size={15} aria-hidden="true" /></button></div>, host);
}
export const followedTitles = (state: ReturnType<PersonalCollectionController["getSnapshot"]>) =>
  new Set(state.states.filter(row => row.is_following).map(row => row.title_id));

function ListForm({ list, initialName = "", onClose, onSaved }: {
  list?: { id: string; name: string; description: string; cover_path?: string | null }; initialName?: string;
  onClose: () => void;
  onSaved: (id: string) => void;
}) {
  const { controller, state } = usePersonalCollection();
  const [name, setName] = useState(list?.name ?? initialName);
  const [description, setDescription] = useState(list?.description ?? "");
  const [error, setError] = useState("");
  const [selecting, setSelecting] = useState(false);
  const [draft, setDraft] = useState<DraftTitle[]>([]);
  // null: se conserva la portada guardada; "remove": se quita al guardar.
  const [cover, setCover] = useState<File | "remove" | null>(null);
  const preview = useMemo(() => cover instanceof File ? URL.createObjectURL(cover) : null, [cover]);
  useEffect(() => () => { if (preview) URL.revokeObjectURL(preview); }, [preview]);
  const saved = useListCovers(controller.userId, [list?.cover_path])(list?.cover_path);
  const { t } = useT();
  const photo = cover === "remove" ? null : preview ?? saved;
  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!listValues(name, description)) {
      setError("Escribe un nombre de 1 a 50 caracteres y una descripción de hasta 160.");
      return;
    }
    setError("");
    const id = list ? (await controller.editList(list.id, name, description) ? list.id : null)
      : await controller.createList(name, description, draft.map(title => title.id));
    if (!id) return;
    // Al editar, si la portada falla el formulario sigue abierto para reintentarla.
    // Al crear, la lista ya existe: se abre y el error queda visible allí.
    const coverSaved = cover === null || (cover === "remove" && !list?.cover_path)
      || await controller.setListCover(id, cover === "remove" ? null : cover);
    if (coverSaved || !list) onSaved(id);
  }
  return <Modal title={t(selecting ? "Seleccionar títulos al crear lista" : list ? "Editar lista" : "Nueva lista")} onClose={onClose} wide={selecting}>
    {selecting ? <>
      <BackButton label={t("Volver al formulario")} onClick={() => setSelecting(false)} />
      <ListTitleSearch draft={draft} onDraft={setDraft} />
    </> : <form onSubmit={submit}>
      <label className="astra-sheet-field">{t("Nombre")}<input aria-label={t("Nombre de la lista")} required maxLength={50} value={name} onChange={event => setName(event.target.value)} /></label>
      <label className="astra-sheet-field">{t("Descripción")}<textarea maxLength={160} value={description} onChange={event => setDescription(event.target.value)} /></label>
      <fieldset className="astra-list-cover">
        <legend className="astra-sheet-label">{t("Portada")}</legend>
        <span className="astra-list-cover-thumb" style={{ background: DEFAULT_COVER }} aria-hidden="true">
          <CoverArt name={name || "·"} posters={[]} photo={photo} />
        </span>
        <span className="astra-list-cover-actions">
          <label className="astra-sheet-secondary astra-pressable">
            {t(photo ? "Cambiar foto" : "Subir foto")}
            <input type="file" accept="image/jpeg,image/png,image/webp" className="sr-only"
              onChange={event => { const file = event.target.files?.[0]; if (file) setCover(file); event.target.value = ""; }} />
          </label>
          {photo && <button type="button" className="astra-sheet-secondary astra-pressable" onClick={() => setCover(list?.cover_path ? "remove" : null)}>{t("Quitar foto")}</button>}
        </span>
        <small>{t(cover === "remove" ? "Se quitará la portada al guardar." : "PNG, JPEG o WebP de hasta 2 MiB. Sin foto se usan los pósters de la lista.")}</small>
      </fieldset>
      {!list && <button type="button" className="astra-sheet-secondary astra-sheet-select astra-pressable" onClick={() => setSelecting(true)}>{t("Seleccionar títulos ({count})", { count: draft.length })}</button>}
      {error && <p role="alert" className="astra-sheet-error">{t(error)}</p>}
      <PersonalFeedback />
      <div className="astra-sheet-actions">
        <button className="astra-sheet-secondary astra-pressable" type="button" onClick={onClose}>{t("Cancelar")}</button>
        <button className="astra-sheet-primary astra-pressable" disabled={state.busy || state.status !== "ready" || !name.trim()}>
          {t(state.busy ? "Guardando…" : list ? "Guardar cambios" : "Crear lista")}
        </button>
      </div>
    </form>}
  </Modal>;
}

export function PersonalCollection({ view, name, query = "", onQuery, navigate }: {
  view: string; name: string; query?: string; onQuery?: (query: string) => void; navigate: (view: string) => void;
}) {
  const { state, controller } = usePersonalCollection();
  const { t } = useT();
  const [kinds, setKinds] = useState<Record<string, string>>({});
  const [sort, setSort] = useState(controller.sort);
  const [selected, setSelected] = useState<PersonalTitle | null>(null);
  const [form, setForm] = useState<"create" | "edit" | "titles" | "access" | null>(null);
  const [idea, setIdea] = useState("");
  // Quitar un título de una lista pide confirmación antes de guardar el cambio.
  const [removing, setRemoving] = useState<{ title: PersonalTitle; from: string; remove(): void } | null>(null);
  useEffect(() => {
    const close = () => { setSelected(null); setForm(null); };
    window.addEventListener("popstate", close);
    window.addEventListener("hashchange", close);
    return () => {
      window.removeEventListener("popstate", close);
      window.removeEventListener("hashchange", close);
    };
  }, []);
  useEffect(() => {
    if (view === "listas" || view.startsWith("lista/")) void controller.refreshIfReady();
  }, [controller, view]);

  const rated = new Set(state.ratings.map(row => row.title_id));
  const favorites = new Set(state.favorites.map(row => row.title_id));
  const watchlist = new Set(state.states.filter(row => row.in_watchlist).map(row => row.title_id));
  const following = followedTitles(state);
  const hub = view === "listas";
  const detail = view.startsWith("lista/");
  const list = state.lists.find(row => `lista/${row.id}` === view);
  const ownsList = !!list && list.owner_id === controller.userId;
  const canEdit = ownsList || state.memberships.some(member => member.list_id === list?.id && member.role === "editor");
  const listItems = new Map<string, typeof state.items>();
  for (const item of state.items) {
    const entries = listItems.get(item.list_id);
    if (entries) entries.push(item);
    else listItems.set(item.list_id, [item]);
  }
  const titleById = new Map(state.titles.map(title => [title.id, title]));
  const ids = view === "favoritas" ? favorites : view === "por-ver" ? watchlist : view === "viendo" ? following
    : detail ? new Set((listItems.get(list?.id ?? "") ?? []).map(row => row.title_id)) : rated;
  const kind = kinds[view] ?? "all";
  const ready = state.status === "ready";
  const disabled = !ready || state.busy;
  const score = (id: string) => titleAverage(state, id);
  const titlesFor = (listId: string) => (listItems.get(listId) ?? []).map(item => titleById.get(item.title_id))
    .filter((title): title is PersonalTitle => !!title);

  const overlays = <>
    {selected && <CatalogInformation key={selected.id} item={selected} onClose={() => setSelected(null)} />}
    {(form === "create" || (form === "edit" && ownsList)) && <ListForm list={form === "edit" ? list : undefined} initialName={idea} onClose={() => setForm(null)}
      onSaved={id => { setForm(null); if (form === "create") navigate(`lista/${id}`); }} />}
    {form === "titles" && list && canEdit && <Modal title={t("Añadir títulos a la lista")} onClose={() => setForm(null)} wide><ListTitleSearch listId={list.id} /></Modal>}
    {form === "access" && list && ownsList && <ListAccessDialog listId={list.id} onClose={() => setForm(null)} />}
    {removing && <Modal title={t("¿Quitar de la lista?")} onClose={() => setRemoving(null)}>
      <p className="astra-sheet-text">{t("«{title}» saldrá de «{list}». Tus notas y tus otras listas no cambian.", { title: removing.title.name, list: removing.from })}</p>
      <div className="astra-sheet-actions">
        <button type="button" className="astra-sheet-secondary astra-pressable" onClick={() => setRemoving(null)}>{t("Cancelar")}</button>
        <button type="button" className="astra-sheet-primary astra-pressable" disabled={disabled}
          onClick={() => { const { remove } = removing; setRemoving(null); remove(); }}>{t("Quitar")}</button>
      </div>
    </Modal>}
  </>;
  if (view === "inicio") return <section className="personal-collection" aria-label={t("Mi colección")} aria-busy={state.busy}>
    <PersonalFeedback />
    <HomeDashboard state={state} name={name} rated={rated} favorites={favorites} sort={sort}
      onSort={value => { setSort(value); controller.setSort(value); }} kind={kind}
      onKind={value => setKinds(previous => ({ ...previous, inicio: value }))} onOpen={setSelected}
      onSearch={() => navigate("descubrir")} onDiscover={() => navigate("descubrir")} />
    {overlays}
  </section>;
  const cardScreen = view === "favoritas" || view === "por-ver" || view === "viendo" ? view : null;
  return <section className="personal-collection" aria-label={t("Mi colección")} aria-busy={state.busy}>
    <PersonalFeedback />
    {state.status === "loading" && <LoadingState label={t("Cargando tu colección…")} cards={6} />}
    {ready && hub && <ListsHub state={state} userId={controller.userId} titlesFor={titlesFor} disabled={disabled}
      counts={{ favoritas: favorites.size, "por-ver": watchlist.size, viendo: following.size }} invitations={<PendingInvitations />}
      onCreate={name => { setIdea(name ?? ""); setForm("create"); }}
      onOpenList={id => navigate(`lista/${id}`)} onOpenSystem={navigate} />}
    {ready && detail && (list ? <ListDetail key={list.id} list={list} state={state} userId={controller.userId} titlesFor={titlesFor}
      score={score} disabled={disabled} onBack={() => navigate("listas")} onEdit={() => setForm("edit")} onOpenTitle={setSelected}
      onAddTitles={() => setForm("titles")} onShare={() => setForm("access")} onRemoveTitle={title => setRemoving({ title, from: list.name, remove: () => void controller.listItem(title.id, list.id, false) })} />
      : <EmptyState title={t("Esta lista no está disponible")} text={t("Vuelve a Tus listas para consultar las que puedes abrir.")}
        action={<button type="button" className="astra-pressable astra-back-pill" onClick={() => navigate("listas")}>{t("Volver a tus listas")}</button>} />)}
    {ready && cardScreen && <TitleCardScreen screen={cardScreen} titles={selectPersonalTitles(state, ids, query, kind, sort)} score={score} filtered={!!query || kind !== "all"}
      kind={kind} onKind={value => setKinds(previous => ({ ...previous, [view]: value }))}
      onReset={() => { setKinds(previous => ({ ...previous, [view]: "all" })); onQuery?.(""); }}
      favorites={favorites} watchlist={watchlist} following={following} disabled={disabled}
      onBack={() => navigate("listas")} onOpen={setSelected} onFavorite={title => void controller.favorite(title.id)}
      onRemove={title => setRemoving({ title, from: t(cardScreen === "viendo" ? "Viendo ahora" : "Por ver"),
        remove: () => void controller.collection(title.id, cardScreen === "viendo" ? "is_following" : "in_watchlist", false) })}
      onCalendar={() => navigate("calendario")} />}
    {overlays}
  </section>;
}
