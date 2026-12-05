"use client";
import { createContext, useContext, useEffect, useState, useSyncExternalStore, type ReactNode } from "react";
import { ArrowRight, Bookmark, Heart, Star } from "lucide-react";
import { getSupabaseClient } from "@/lib/supabase-client";
import { PersonalCollectionController, personalAverage, personalScore, selectPersonalTitles, type PersonalTitle } from "@/lib/personal-collection";
import { CatalogInformation, CatalogPoster } from "./catalog-search";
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
export function PersonalCollection({ view, name, navigate }: { view: string; name: string; navigate: (view: string) => void }) {
  const { state, controller } = usePersonalCollection();
  const [queries, setQueries] = useState<Record<string, string>>({});
  const [kind, setKind] = useState("all");
  const [sort, setSort] = useState(controller.sort);
  const [selected, setSelected] = useState<PersonalTitle | null>(null);
  const [creating, setCreating] = useState(false);
  const [listName, setListName] = useState("");
  const [description, setDescription] = useState("");
  useEffect(() => {
    const close = () => { setSelected(null); setCreating(false); };
    window.addEventListener("popstate", close); window.addEventListener("hashchange", close);
    return () => { window.removeEventListener("popstate", close); window.removeEventListener("hashchange", close); };
  }, []);
  const rated = new Set(state.ratings.map(row => row.title_id));
  const favorites = new Set(state.favorites.map(row => row.title_id));
  const watchlist = new Set(state.states.filter(row => row.in_watchlist).map(row => row.title_id));
  const list = state.lists.find(row => `lista/${row.id}` === view);
  const ids = view === "favoritas" ? favorites : view === "por-ver" ? watchlist : view === "viendo" ? new Set(state.states.filter(row => row.is_following).map(row => row.title_id))
    : view.startsWith("lista/") ? new Set(state.items.filter(row => row.list_id === list?.id).map(row => row.title_id)) : rated;
  const query = queries[view] ?? "";
  const titles = selectPersonalTitles(state, ids, query, kind, sort);
  const heading = view === "inicio" ? `Hola, ${name.split(" ")[0]}.` : view === "listas" ? "Mis listas" : view === "por-ver" ? "Por ver" : view === "favoritas" ? "Favoritas" : view === "viendo" ? "Seguimiento" : list?.name ?? "Lista no disponible";
  const summary = <div className="collection-summary">{[["inicio", "Puntuadas", rated.size, Star], ["por-ver", "Por ver", watchlist.size, Bookmark], ["favoritas", "Favoritas", favorites.size, Heart]].map(([id, label, count, Icon]) => {
    const Mark = Icon as typeof Star;
    return <button key={id as string} onClick={() => navigate(id as string)}><Mark size={17} /><strong>{count as number}</strong><span>{label as string}</span></button>;
  })}</div>;
  return <section className="personal-collection" aria-label="Mi colección real" aria-busy={state.busy}>
    <header className="page-heading"><div><span className="eyebrow">TU COLECCIÓN</span><h1 tabIndex={-1}>{heading}</h1><p>{view === "inicio" ? "Las historias que ya son parte de ti." : list?.description || "Tus historias, guardadas en tu cuenta."}</p></div>
      {view === "listas" && <button className="button primary" onClick={() => setCreating(true)} disabled={state.status !== "ready" || state.busy}>Nueva lista</button>}</header>
    <button className="home-search" onClick={() => navigate("descubrir")}><span>Busca una historia para tu colección</span><ArrowRight size={18} /></button>
    <PersonalFeedback />
    {state.status === "loading" ? <LoadingState label="Cargando tu colección…" cards={6} /> : state.status === "ready" && <>
      {summary}
      {view === "listas" ? <><h2>Creadas por ti</h2>{state.lists.length ? <div className="list-grid">{state.lists.map(list => <button className="button personal-list" key={list.id} onClick={() => navigate(`lista/${list.id}`)}><strong>{list.name}</strong><span>{state.items.filter(row => row.list_id === list.id).length} títulos</span></button>)}</div>
        : <EmptyState title="Tu primera lista empieza aquí" text="Crea una lista y guarda títulos desde su ficha." />}</> : <>
        <div className="section-heading"><h2>{view === "inicio" ? "Mis puntuadas" : `${ids.size} títulos`}</h2><label className="sort">Ordenar <select aria-label="Ordenar títulos" value={sort} onChange={event => { setSort(event.target.value); controller.setSort(event.target.value); }}><option value="recent">Recientes</option><option value="rating">Mejor puntuadas</option><option value="title">Alfabético</option><option value="year">Año</option></select></label></div>
        <div className="search-field"><input aria-label={view === "inicio" ? "Buscar en tu colección" : "Buscar en esta lista"} placeholder="Buscar en tu colección…" value={query} onChange={event => setQueries(value => ({ ...value, [view]: event.target.value }))} /></div>
        <div className="filters" role="group" aria-label="Filtrar por tipo">{[["all", "Todas"], ["movie", "Películas"], ["series", "Series"], ["anime", "Animes"]].map(([value, label]) => <button key={value} aria-pressed={kind === value} className={kind === value ? "active" : ""} onClick={() => setKind(value)}>{label}</button>)}</div>
        {titles.length ? <div className="title-grid">{titles.map(title => <article className="catalog-card" key={title.id}><button className="catalog-open" aria-label={`Ver ficha de ${title.name}`} onClick={() => setSelected(title)}><CatalogPoster item={title} /><strong>{title.name}</strong></button>
          <span className="card-meta">{title.year ?? "Año no disponible"} · {LABELS[title.mediaType]}</span><span className="personal-card-score">{personalScore(personalAverage(state.ratings.filter(row => row.title_id === title.id)))}</span></article>)}</div>
          : <EmptyState title={query || kind !== "all" ? "No encontramos ese título" : "Aún no hay títulos aquí"} text={view === "inicio" ? "Ve a Descubrir y puntúa tu primera historia." : "Guarda títulos desde su ficha para encontrarlos aquí."} action={<button className="button" onClick={() => navigate("descubrir")}>Explorar títulos <ArrowRight size={16} /></button>} />}
      </>}
    </>}
    {selected && <CatalogInformation key={selected.id} item={selected} onClose={() => setSelected(null)} />}
    {creating && <Modal title="Nueva lista" onClose={() => setCreating(false)}><form onSubmit={async event => {
      event.preventDefault(); const id = await controller.createList(listName, description);
      if (id) { setCreating(false); setListName(""); setDescription(""); navigate(`lista/${id}`); }
    }}><label className="field">Nombre<input aria-label="Nombre de la lista" required minLength={1} maxLength={50} value={listName} onChange={event => setListName(event.target.value)} /></label>
      <label className="field">Descripción<textarea aria-label="Descripción" maxLength={160} value={description} onChange={event => setDescription(event.target.value)} /></label><PersonalFeedback /><button className="button primary" disabled={state.busy || !listName.trim()}>Crear lista</button></form></Modal>}
  </section>;
}
