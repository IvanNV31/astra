"use client";
import { createContext, useContext, useEffect, useState, useSyncExternalStore, type ReactNode, type FormEvent } from "react";
import { ArrowLeft, ArrowRight, Bookmark, CalendarDays, Eye, Heart, List, Pencil, Star } from "lucide-react";
import { getSupabaseClient } from "@/lib/supabase-client";
import { PersonalCollectionController, personalAverage, personalScore, listValues, selectPersonalTitles, type PersonalTitle } from "@/lib/personal-collection";
import { CatalogInformation, CatalogPoster } from "./catalog-search";
import { ListComparison } from "./list-comparison";
import { ListTitleSearch, ListAccessDialog, PendingInvitations, type DraftTitle } from "./list-tools";
import { EmptyState, LoadingState, Modal } from "./ui";

const PersonalContext = createContext<PersonalCollectionController | null>(null);
export function PersonalCollectionProvider({ userId, children }: { userId: string; children: ReactNode }) {
  const [controller] = useState(() => new PersonalCollectionController(userId, getSupabaseClient()!));
  useEffect(() => { void controller.refresh(); return () => controller.dispose(); }, [controller]);
  return <PersonalContext.Provider value={controller}>{children}</PersonalContext.Provider>;
}
export function usePersonalCollection() {
  const controller = useContext(PersonalContext);
  if (!controller) throw new Error("Personal collection requires a verified account");
  const state = useSyncExternalStore(controller.subscribe, controller.getSnapshot, controller.getSnapshot);
  return { controller, state };
}
export function PersonalFeedback() {
  const { controller, state } = usePersonalCollection();
  return <>{state.error && <div className="catalog-errors"><p role="alert">{state.error}</p>{state.status === "error" && <button className="button" disabled={state.busy} onClick={() => void controller.refresh()}>Reintentar colección</button>}</div>}
    {state.notice && <p className="personal-notice" role="status">{state.notice}</p>}</>;
}
const LABELS = { movie: "Película", series: "Serie", anime: "Anime" };
const TYPES = [["all", "Todas"], ["movie", "Películas"], ["series", "Series"], ["anime", "Animes"]];
export const followedTitles = (state: ReturnType<PersonalCollectionController["getSnapshot"]>) =>
  new Set(state.states.filter(row => row.is_following).map(row => row.title_id));

function ListForm({ list, onClose, onSaved }: {
  list?: { id: string; name: string; description: string };
  onClose: () => void;
  onSaved: (id: string) => void;
}) {
  const { controller, state } = usePersonalCollection();
  const [name, setName] = useState(list?.name ?? "");
  const [description, setDescription] = useState(list?.description ?? "");
  const [error, setError] = useState("");
  const [selecting, setSelecting] = useState(false);
  const [draft, setDraft] = useState<DraftTitle[]>([]);
  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!listValues(name, description)) {
      setError("Escribe un nombre de 1 a 50 caracteres y una descripción de hasta 160.");
      return;
    }
    setError("");
    const id = list ? (await controller.editList(list.id, name, description) ? list.id : null)
      : await controller.createList(name, description, draft.map(title => title.id));
    if (id) onSaved(id);
  }
  return <Modal title={selecting ? "Seleccionar títulos al crear lista" : list ? "Editar lista" : "Nueva lista"} onClose={onClose}>
    {selecting ? <><button className="back-link" type="button" onClick={() => setSelecting(false)}>Volver al formulario</button><ListTitleSearch draft={draft} onDraft={setDraft} /></> : <form onSubmit={submit}>
      <label className="field">Nombre<input aria-label="Nombre de la lista" required maxLength={50} value={name} onChange={event => setName(event.target.value)} /></label>
      <label className="field">Descripción<textarea maxLength={160} value={description} onChange={event => setDescription(event.target.value)} /></label>
      {!list && <button className="button" type="button" onClick={() => setSelecting(true)}>Seleccionar títulos ({draft.length})</button>}
      {error && <p role="alert" className="form-error">{error}</p>}
      <PersonalFeedback />
      <div className="form-actions">
        <button className="button" type="button" onClick={onClose}>Cancelar</button>
        <button className="button primary" disabled={state.busy || state.status !== "ready" || !name.trim()}>
          {state.busy ? "Guardando…" : list ? "Guardar cambios" : "Crear lista"}
        </button>
      </div>
    </form>}
  </Modal>;
}

export function PersonalCollection({ view, name, navigate }: { view: string; name: string; navigate: (view: string) => void }) {
  const { state, controller } = usePersonalCollection();
  const [queries, setQueries] = useState<Record<string, string>>({});
  const [kinds, setKinds] = useState<Record<string, string>>({});
  const [sort, setSort] = useState(controller.sort);
  const [comparison,setComparison] = useState(false);
  const [selected, setSelected] = useState<PersonalTitle | null>(null);
  const [form, setForm] = useState<"create" | "edit" | "titles" | "access" | null>(null);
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
  const query = queries[view] ?? "";
  const kind = kinds[view] ?? "all";
  const titles = selectPersonalTitles(state, ids, query, kind, sort);
  const heading = view === "inicio" ? `Hola, ${name.split(" ")[0]}.`
    : ({ listas: "Mis listas", "por-ver": "Por ver", favoritas: "Favoritas", viendo: "Viendo" } as Record<string, string>)[view]
      ?? list?.name ?? (state.status === "loading" ? "Lista" : "Lista no disponible");
  const summary = [
    { id: "inicio", label: "Puntuadas", count: rated.size, Icon: Star },
    { id: "por-ver", label: "Por ver", count: watchlist.size, Icon: Bookmark },
    { id: "favoritas", label: "Favoritas", count: favorites.size, Icon: Heart },
    { id: "viendo", label: "Viendo", count: following.size, Icon: Eye },
  ];
  const ready = state.status === "ready";
  const disabled = !ready || state.busy;

  function renderLists(shared: boolean) {
    const lists = state.lists.filter(row => (row.owner_id !== controller.userId) === shared);
    return <section className="section" aria-label={shared ? "Compartidas conmigo" : "Creadas por ti"}>
      <div className="section-heading"><h2>{shared ? "Compartidas conmigo" : "Creadas por ti"}</h2><span>{lists.length}</span></div>
      {lists.length ? <div className="list-grid">{lists.map(row => {
        const items = listItems.get(row.id) ?? [];
        const covers = items.map(item => titleById.get(item.title_id)).filter((title): title is PersonalTitle => !!title?.posterUrl).slice(0, 3);
        const member = state.memberships.find(member => member.list_id === row.id);
        return <button className="list-card personal-list-card" key={row.id} onClick={() => navigate(`lista/${row.id}`)}>
          <span className="list-art" aria-hidden="true">{covers.length
            ? covers.map(title => <CatalogPoster key={title.id} item={title} decorative />) : <List size={24} />}</span>
          <span className="list-card-info"><strong>{row.name}</strong>
            <span>{items.length} {items.length === 1 ? "título" : "títulos"}{shared ? member?.role === "editor" ? " · Edición" : " · Lectura" : ""}</span>
          </span><ArrowRight size={16} />
        </button>;
      })}</div> : <p className="form-hint">{shared ? "Todavía no tienes listas compartidas." : "Crea una lista y guarda títulos desde su ficha."}</p>}
    </section>;
  }

  return <section className="personal-collection" aria-label="Mi colección real" aria-busy={state.busy}>
    {detail && <button className="back-link" onClick={() => navigate("listas")}><ArrowLeft size={16} /> Mis listas</button>}
    <header className="page-heading">
      <div><span className="eyebrow">TU COLECCIÓN</span><h1 tabIndex={-1}>{heading}</h1>
        {list?.description && <p>{list.description}</p>}
        {list && !ownsList && <p>{state.memberships.some(row => row.list_id === list.id && row.role === "editor") ? "Lista compartida · Edición" : "Lista compartida · Lectura"}</p>}
      </div>
      {hub && <button className="button primary" onClick={() => setForm("create")} disabled={disabled}>Nueva lista</button>}
      {ownsList && <button className="button" onClick={() => setForm("edit")} disabled={disabled}><Pencil size={16} />Editar lista</button>}
    </header>
    {list && <div className="detail-actions">{canEdit && <button className="button primary" disabled={disabled} onClick={() => setForm("titles")}>Añadir títulos</button>}
      {ownsList && <button className="button" disabled={disabled} onClick={() => setForm("access")}>Compartir y gestionar acceso</button>}</div>}
    {view === "inicio" && <button className="home-search" onClick={() => navigate("descubrir")}>
      <span>Busca una historia para tu colección</span><ArrowRight size={18} />
    </button>}
    {view === "viendo" && <button className="button" onClick={() => navigate("calendario")}><CalendarDays size={16} />Ver calendario</button>}
    <PersonalFeedback />
    {list && ready && <><div className="detail-actions" role="group" aria-label="Sección de la lista"><button className="button" aria-pressed={!comparison} onClick={()=>setComparison(false)}>Contenido</button><button className="button" aria-pressed={comparison} onClick={()=>setComparison(true)}>Comparación de notas</button></div><ListComparison key={list.id} listId={list.id} showComparison={comparison} /></>}
    {state.status === "loading" && <LoadingState label="Cargando tu colección…" cards={6} />}
    {ready && <>
      {(hub || !detail) && <nav className="collection-summary" aria-label="Listas de la colección">{summary.map(({ id, label, count, Icon }) =>
        <button key={id} aria-current={view === id ? "page" : undefined} onClick={() => navigate(id)}>
          <Icon size={17} /><strong>{count}</strong><span>{label}</span>
        </button>)}</nav>}
      {hub && <>
        <button className="text-button" disabled={disabled} onClick={() => void controller.refresh()}>Actualizar listas</button>
        <PendingInvitations />
        {renderLists(false)}
        {renderLists(true)}
      </>}
      {detail && !list && <EmptyState title="Esta lista no está disponible" text="Vuelve a Mis listas para consultar las que puedes abrir." />}
      {!hub && (!detail || list) && (!detail || !comparison) && <>
        <div className="section-heading"><h2>{view === "inicio" ? "Mis puntuadas" : `${ids.size} ${ids.size === 1 ? "título" : "títulos"}`}</h2>
          <label className="sort">Ordenar <select aria-label="Ordenar títulos" value={sort} onChange={event => { setSort(event.target.value); controller.setSort(event.target.value); }}>
            <option value="recent">Recientes</option><option value="rating">Mejor puntuadas</option><option value="title">Alfabético</option><option value="year">Año</option>
          </select></label>
        </div>
        <div className="search-field"><input aria-label={view === "inicio" ? "Buscar en tu colección" : "Buscar en esta lista"} placeholder="Buscar títulos…" value={query}
          onChange={event => setQueries(value => ({ ...value, [view]: event.target.value }))} /></div>
        <div className="filters" role="group" aria-label="Filtrar por tipo">{TYPES.map(([value, label]) =>
          <button key={value} aria-pressed={kind === value} className={kind === value ? "active" : ""} onClick={() => setKinds(previous => ({ ...previous, [view]: value }))}>{label}</button>)}
          {(query || kind !== "all") && <button onClick={() => {
            setKinds(previous => ({ ...previous, [view]: "all" }));
            setQueries(previous => ({ ...previous, [view]: "" }));
          }}>Restablecer filtros</button>}
        </div>
        {titles.length ? <div className="title-grid">{titles.map(title => {
          const favorite = favorites.has(title.id);
          const pending = watchlist.has(title.id);
          const follows = following.has(title.id);
          return <article className="catalog-card personal-title-card" key={title.id}>
            <button className="catalog-open" aria-label={`Ver ficha de ${title.name}`} onClick={() => setSelected(title)}>
              <CatalogPoster item={title} /><strong>{title.name}</strong>
            </button>
            <span className="card-meta">{title.year ?? "Año no disponible"} · {LABELS[title.mediaType]}</span>
            <span className="personal-card-score">{personalScore(personalAverage(state.ratings.filter(row => row.title_id === title.id)))}</span>
            <div className="personal-card-actions">
              <button className="icon-button" aria-label={`${favorite ? "Quitar de" : "Añadir a"} Favoritas: ${title.name}`}
                aria-pressed={favorite} disabled={disabled} onClick={() => void controller.favorite(title.id)}><Heart size={18} fill={favorite ? "currentColor" : "none"} /></button>
              <button className="icon-button" aria-label={`${pending ? "Quitar de" : "Añadir a"} Por ver: ${title.name}`}
                aria-pressed={pending} disabled={disabled || (!pending && rated.has(title.id))}
                onClick={() => void controller.collection(title.id, "in_watchlist")}><Bookmark size={18} fill={pending ? "currentColor" : "none"} /></button>
              {list && canEdit && <button className="text-button" disabled={disabled} onClick={() => void controller.listItem(title.id, list.id, false)}>Quitar de la lista: {title.name}</button>}
              {follows && view === "viendo" && <button className="text-button" disabled={disabled}
                onClick={() => void controller.collection(title.id, "is_following")}>Dejar de seguir</button>}
            </div>
          </article>;
        })}</div>
          : <EmptyState title={query || kind !== "all" ? "No encontramos ese título" : "Aún no hay títulos aquí"}
            text={view === "inicio" ? "Ve a Descubrir y puntúa tu primera historia." : view === "viendo" ? "Sigue una serie o anime desde su ficha." : "Guarda títulos desde su ficha para encontrarlos aquí."}
            action={<button className="button" onClick={() => navigate("descubrir")}>Explorar títulos <ArrowRight size={16} /></button>} />}
      </>}
    </>}
    {form === "titles" && list && canEdit && <Modal title="Añadir títulos a la lista" onClose={() => setForm(null)} wide><ListTitleSearch listId={list.id} /></Modal>}
    {form === "access" && list && ownsList && <ListAccessDialog listId={list.id} onClose={() => setForm(null)} />}
    {selected && <CatalogInformation key={selected.id} item={selected} onClose={() => setSelected(null)} />}
    {(form === "create" || (form === "edit" && ownsList)) && <ListForm list={form === "edit" ? list : undefined} onClose={() => setForm(null)}
      onSaved={id => { setForm(null); if (form === "create") navigate(`lista/${id}`); }} />}
  </section>;
}
