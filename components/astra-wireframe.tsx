"use client";

import { useEffect, useRef, useState, useSyncExternalStore, type FormEvent } from "react";
import { ArrowDownUp, ArrowLeft, ArrowRight, Bookmark, CalendarDays, Check, ChevronLeft, ChevronRight, Compass, Grid2X2, Heart, Home, List, ListPlus, LogOut, Moon, Play, Plus, Search, Settings, SlidersHorizontal, Sparkles, Star, Sun, UserRound, Users, X } from "lucide-react";
import { CALENDAR_EVENTS, KIND_LABELS, type MediaKind, type Title, type UserList } from "@/lib/demo-data";
import { dispatch, getSnapshot, serverState, subscribe } from "@/lib/demo-store";
import { average, filterTitles, normalize, type Action, type DemoState } from "@/lib/wireframe-state";
import { EmptyState, formatRating, Modal, Poster, RatingInput, Stars } from "./ui";
import { AccountProfile } from "./account-profile";
import { profileInitials } from "@/lib/profile-initials";

const NAV = [
  { id: "inicio", label: "Inicio", icon: Home },
  { id: "listas", label: "Mis listas", icon: List },
  { id: "calendario", label: "Calendario", icon: CalendarDays },
  { id: "descubrir", label: "Descubrir", icon: Compass },
  { id: "perfil", label: "Perfil", icon: UserRound },
];
const EXTRA_VIEWS = ["configuracion", "por-ver", "favoritas", "viendo", "login"];
const VIEW_LABELS: Record<string, string> = { inicio: "Inicio", listas: "Mis listas", calendario: "Calendario", descubrir: "Descubrir", perfil: "Perfil", configuracion: "Configuración", "por-ver": "Por ver", favoritas: "Favoritas", viendo: "Viendo", login: "Acceso" };
function readView() {
  let hash: string;
  try { hash = decodeURIComponent(window.location.hash.slice(1)); } catch { return "inicio"; }
  return [...NAV.map(n => n.id), ...EXTRA_VIEWS].includes(hash) || hash.startsWith("lista/") ? hash : "inicio";
}
function subscribeView(notify: () => void) {
  window.addEventListener("hashchange", notify); window.addEventListener("popstate", notify);
  return () => { window.removeEventListener("hashchange", notify); window.removeEventListener("popstate", notify); };
}
type ModalName = "title" | "rate" | "save" | "create" | "views" | "reset" | null;

export default function AstraWireframe({ onSignOut }: { onSignOut: () => void }) {
  const state = useSyncExternalStore(subscribe, getSnapshot, () => serverState);
  const view = useSyncExternalStore(subscribeView, readView, () => "inicio");
  const [queries, setQueries] = useState<Record<string, string>>({});
  const [kind, setKind] = useState<MediaKind | "todos">("todos");
  const [sort, setSort] = useState("recent");
  const [modal, setModal] = useState<ModalName>(null);
  const [titleId, setTitleId] = useState<string | null>(null);
  const [notice, setNotice] = useState("");
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const mainRef = useRef<HTMLElement>(null);
  const query = queries[view] ?? "";
  const activeTitle = state.titles.find(t => t.id === titleId);
  const currentList = view.startsWith("lista/") ? state.lists.find(l => l.id === view.slice(6)) : undefined;
  const rated = state.titles.filter(t => t.rating > 0);
  const favorites = state.titles.filter(t => t.favorite);
  const watching = state.titles.filter(t => t.watching);
  const watchlist = state.titles.filter(t => t.watchlist);
  const navActive = view.startsWith("lista/") || ["favoritas", "por-ver"].includes(view) ? "listas" : view === "viendo" ? "inicio" : view === "configuracion" ? "perfil" : view;
  const pageLabel = currentList?.name ?? VIEW_LABELS[view] ?? "Lista";
  const accountView = view === "perfil" || view === "configuracion";

  useEffect(() => {
    const frame = requestAnimationFrame(() => mainRef.current?.querySelector<HTMLElement>("h1")?.focus({ preventScroll: true }));
    return () => cancelAnimationFrame(frame);
  }, [view]);
  useEffect(() => {
    const closeOverlays = () => { setModal(null); setNotice(""); };
    window.addEventListener("popstate", closeOverlays); window.addEventListener("hashchange", closeOverlays);
    return () => { window.removeEventListener("popstate", closeOverlays); window.removeEventListener("hashchange", closeOverlays); };
  }, []);

  function navigate(next: string) {
    setModal(null); setNotice("");
    window.history.pushState(null, "", `#${next}`);
    window.dispatchEvent(new PopStateEvent("popstate"));
    window.scrollTo(0, 0);
  }
  function notify(message: string) {
    if (toastTimer.current) clearTimeout(toastTimer.current);
    setNotice(message);
    toastTimer.current = setTimeout(() => setNotice(""), 4000);
  }
  function update(action: Action, message?: string) {
    const saved = dispatch(action);
    if (!saved) notify("El navegador no permite guardar. Los cambios durarán esta sesión.");
    else if (message) notify(message);
  }
  function openTitle(title: Title) { setTitleId(title.id); setModal("title"); }
  function toggleFavorite(title: Title) { update({ type: "favorite", id: title.id }, title.favorite ? "Quitada de Favoritas" : "Añadida a Favoritas"); }
  function toggleWatchlist(title: Title) { update({ type: "watchlist", id: title.id }, title.watchlist ? "Quitada de Por ver" : "Añadida a Por ver"); }
  const cards = (titles: Title[], emptyText = "Prueba con otro título o cambia el filtro.") => {
    let results = filterTitles(titles, query, kind);
    if (sort === "rating") results = [...results].sort((a, b) => b.rating - a.rating);
    if (sort === "title") results = [...results].sort((a, b) => a.name.localeCompare(b.name, "es"));
    return results.length ? <div className="title-grid">{results.map(title => <TitleCard key={title.id} title={title} onOpen={() => openTitle(title)} onFavorite={() => toggleFavorite(title)} onRate={() => { setTitleId(title.id); setModal("rate"); }} />)}</div>
      : <EmptyState title={query ? "No encontramos ese título" : "Aún no hay títulos aquí"} text={emptyText} action={<button className="button" onClick={() => navigate("descubrir")}>Explorar títulos <ArrowRight size={16} /></button>} />;
  };
  const filters = <div className="filters" role="group" aria-label="Filtrar por tipo">{(["todos", "pelicula", "serie", "anime"] as const).map(value => <button key={value} className={kind === value ? "active" : ""} aria-pressed={kind === value} onClick={() => setKind(value)}>{({ todos: "Todas", pelicula: "Películas", serie: "Series", anime: "Animes" })[value]}</button>)}</div>;

  return <div className="astra" data-surface={accountView ? "account" : "preview"} data-theme={state.preferences.theme} data-reduced-motion={state.preferences.reducedMotion}>
    <a href="#main-content" className="skip-link" onClick={e => { e.preventDefault(); mainRef.current?.focus(); }}>Saltar al contenido</a>
    {view === "login" ? <SessionPanel name={state.preferences.name} onBack={() => navigate("inicio")} onSignOut={onSignOut} /> : <>
      <aside className="sidebar"><a href="#inicio" className="brand" onClick={e => { e.preventDefault(); navigate("inicio"); }}><span className="brand-symbol">✦</span><span>Astra<span className="brand-subtitle">Tu universo de historias</span></span></a>
        <span className="sidebar-label">MI ESPACIO</span>
        <nav className="desktop-nav" aria-label="Navegación principal">{NAV.map(({ id, label, icon: Icon }) => <button key={id} aria-current={navActive === id ? "page" : undefined} onClick={() => navigate(id)}><Icon size={20} strokeWidth={1.6} />{label}{id === "listas" && !accountView && <span className="nav-count">{state.lists.length}</span>}</button>)}</nav>
        <div className="sidebar-bottom"><button className="settings-link" onClick={() => navigate("configuracion")} aria-current={view === "configuracion" ? "page" : undefined}><Settings size={19} />Configuración</button><button className="settings-link" onClick={onSignOut}><LogOut size={18} />Cerrar sesión</button><div className="sidebar-profile"><span className="avatar" aria-hidden="true">{profileInitials(state.preferences.name)}</span><span><strong>{state.preferences.name}</strong><small>@{state.preferences.username}</small></span><span className="demo-dot" title="Sesión iniciada" /></div><span className="wireframe-label">{accountView ? "ASTRA" : "WIREFRAME"}<span>{accountView ? "CUENTA PERSONAL" : "01 / DATOS DE PRUEBA"}</span></span></div>
      </aside>
      <div className="workspace"><header className="topbar"><div className="mobile-brand"><span aria-hidden="true">✦</span> Astra</div><div className="breadcrumb">Mi espacio <ChevronRight size={13} /><span>{pageLabel}</span></div><div className="topbar-actions"><button className="index-button" onClick={() => setModal("views")}><Grid2X2 size={16} /><span>Vistas</span></button><button className="icon-button" aria-label="Abrir configuración" onClick={() => navigate("configuracion")}><Settings size={19} /></button></div></header>
        <div className="content-layout"><main id="main-content" ref={mainRef} className="main-content" tabIndex={-1}>
          {view === "inicio" && <>
            <PageHeading eyebrow="TU COLECCIÓN" title={`Hola, ${state.preferences.name.split(" ")[0]}.`} description="Las historias que ya son parte de ti." />
            <button className="home-search" onClick={() => navigate("descubrir")}><Search size={19} /><span>Busca una historia para tu colección</span><span className="search-shortcut"><ArrowRight size={15} /></span></button>
            {watching.length > 0 && <section className="section"><SectionHeading title="Seguir viendo" action={<button className="text-button" onClick={() => navigate("viendo")}>Ver todas <ArrowRight size={14} /></button>} /><div className="watching-row">{watching.slice(0, 2).map((title, i) => <button className="watching-card" key={title.id} onClick={() => openTitle(title)}><Poster title={title} small /><span className="watching-copy"><span className="mini-label">{KIND_LABELS[title.kind]}</span><strong>{title.name}</strong><span>Temporada {i + 1} · Episodio {i ? 4 : 3}</span><span className="progress"><span style={{ width: `${i ? 38 : 65}%` }} /></span></span><Play size={17} /></button>)}</div></section>}
            <div className="collection-summary"><button onClick={() => navigate("inicio")}><Star size={17} /><strong>{rated.length}</strong><span>Puntuadas</span></button><button onClick={() => navigate("por-ver")}><Bookmark size={17} /><strong>{watchlist.length}</strong><span>Por ver</span></button><button onClick={() => navigate("favoritas")}><Heart size={17} /><strong>{favorites.length}</strong><span>Favoritas</span></button></div>
            <section className="section"><SectionHeading title="Mis puntuadas" action={<label className="sort"><ArrowDownUp size={14} /><select aria-label="Ordenar títulos" value={sort} onChange={e => setSort(e.target.value)}><option value="recent">Recientes</option><option value="rating">Mejor puntuadas</option><option value="title">Alfabético</option></select></label>} /><SearchField value={query} onChange={value => setQueries({ ...queries, [view]: value })} placeholder="Buscar en tu colección…" />{filters}{cards(rated, "Ve a Descubrir y puntúa tu primera historia.")}</section>
          </>}
          {view === "listas" && <><PageHeading eyebrow="GUARDA Y ORGANIZA" title="Mis listas" description="Un lugar para cada historia." action={<button className="button primary" onClick={() => setModal("create")}><Plus size={17} />Nueva lista</button>} /><div className="system-lists">{[{ id: "por-ver", name: "Por ver", count: watchlist.length, icon: Bookmark }, { id: "favoritas", name: "Favoritas", count: favorites.length, icon: Heart }, { id: "inicio", name: "Puntuadas", count: rated.length, icon: Star }].map(({ id, name, count, icon: Icon }) => <button key={id} className="system-list" onClick={() => navigate(id)}><span className="system-list-icon"><Icon size={23} strokeWidth={1.4} /></span><strong>{name}</strong><span>{count} títulos</span><ArrowRight size={16} /></button>)}</div><section className="section"><SectionHeading title="Creadas por ti" action={<span className="muted">{state.lists.length} listas</span>} /><div className="list-grid">{state.lists.map(list => <ListCard key={list.id} list={list} titles={state.titles} onOpen={() => navigate(`lista/${list.id}`)} />)}</div></section></>}
          {(view.startsWith("lista/") || ["por-ver", "favoritas", "viendo"].includes(view)) && <><button className="back-link" onClick={() => navigate(view === "viendo" ? "inicio" : "listas")}><ArrowLeft size={16} />Volver</button><PageHeading eyebrow={currentList?.shared ? "LISTA COMPARTIDA · 3 PERSONAS" : "TU COLECCIÓN"} title={pageLabel} description={currentList?.description ?? ({ "por-ver": "Las que tienes pendientes.", favoritas: "Historias a las que siempre volverías.", viendo: "Un episodio más cerca del final." }[view]) ?? "Esta lista ya no está disponible."} />{currentList && <div className="list-detail-meta"><span>{currentList.titleIds.length} títulos</span>{currentList.shared && <span className="members"><span>I</span><span>A</span><span>L</span> Lista de ejemplo</span>}<button className="text-button" onClick={() => navigate("descubrir")}><Plus size={16} />Añadir títulos</button></div>}<SearchField value={query} onChange={value => setQueries({ ...queries, [view]: value })} placeholder="Buscar en esta lista…" />{filters}{cards(currentList ? state.titles.filter(t => currentList.titleIds.includes(t.id)) : view === "por-ver" ? watchlist : view === "favoritas" ? favorites : view === "viendo" ? watching : [], "Guarda títulos desde su ficha para encontrarlos aquí.")}</>}
          {view === "descubrir" && <Discover titles={state.titles} query={query} onQuery={value => setQueries({ ...queries, [view]: value })} filters={filters} filterKind={kind} onOpen={openTitle} onFavorite={toggleFavorite} onRate={title => { setTitleId(title.id); setModal("rate"); }} />}
          {view === "calendario" && <Calendar titles={state.titles} onOpen={openTitle} />}
          {view === "perfil" && <AccountProfile name={state.preferences.name} username={state.preferences.username} onSettings={() => navigate("configuracion")} onDiscover={() => navigate("descubrir")} onSignOut={onSignOut} />}
          {view === "configuracion" && <Configuration state={state} onBack={() => navigate("perfil")} onSave={value => update({ type: "preferences", value }, "Configuración guardada")} onReset={() => setModal("reset")} onSignOut={onSignOut} />}
          <footer className="page-footer"><span>✦ Astra</span><span>{accountView ? "Tu cuenta en Astra" : "Wireframe · contenido de ejemplo"}</span></footer>
        </main>
        {!accountView && <aside className="right-panel"><section className="radar"><div className="panel-heading"><h2>Mi radar</h2><span>Personal</span></div><strong className="radar-number">{rated.length}<span>historias puntuadas</span></strong><div className="radar-stat"><span>Tu nota media</span><strong>{formatRating(average(rated.map(t => t.rating)))} <Star size={12} /></strong></div><div className="radar-stat"><span>Por descubrir</span><strong>{watchlist.length}</strong></div><div className="radar-stat"><span>Favoritas</span><strong>{favorites.length}</strong></div></section><section className="panel-section"><div className="panel-heading"><h2>En tu calendario</h2><CalendarDays size={16} /></div>{CALENDAR_EVENTS.slice(0, 2).map(event => { const title = state.titles.find(t => t.id === event.titleId)!; return <button className="upcoming-item" key={event.date} onClick={() => navigate("calendario")}><Poster title={title} small /><span><strong>{title.name}</strong><span>{event.episode}</span><small>{event.date === "2026-11-30" ? "30 nov." : "3 dic."} · {event.time}</small></span></button>; })}</section><section className="discover-callout"><Sparkles size={23} strokeWidth={1.2} /><h2>Una historia más.</h2><p>Encuentra algo que te apetezca ver.</p><button className="text-button" onClick={() => navigate("descubrir")}>Ir a Descubrir <ArrowRight size={15} /></button></section><p className="demo-note">Estás explorando una colección de ejemplo. Tus cambios se guardan en este navegador.</p></aside>}</div>
      </div>
      <nav className="bottom-nav" aria-label="Navegación móvil">{NAV.map(({ id, label, icon: Icon }) => <button key={id} aria-current={navActive === id ? "page" : undefined} onClick={() => navigate(id)}>{id === "perfil" ? <span className="nav-avatar" aria-hidden="true">{profileInitials(state.preferences.name)}</span> : <Icon size={21} strokeWidth={1.6} />}<span>{label}</span></button>)}</nav>
    </>}
    {notice && <div className="toast" role="status"><Check size={16} /><span>{notice}</span><button onClick={() => setNotice("")} aria-label="Cerrar aviso"><X size={15} /></button></div>}
    {modal === "views" && <Modal key="views" title="Vistas del wireframe" onClose={() => setModal(null)}><p className="form-hint">Primer corte: pantallas principales y configuración simple.</p><div className="view-index">{[...NAV.map(n => n.id), "por-ver", "favoritas", "viendo", "configuracion", "login"].map(id => <button key={id} onClick={() => navigate(id)}><span>{VIEW_LABELS[id]}</span><ArrowRight size={15} /></button>)}</div><p className="form-hint">Las fichas se abren al tocar un título. Desde ellas puedes puntuar y guardar en listas.</p></Modal>}
    {activeTitle && ["title", "rate", "save"].includes(modal ?? "") && <Modal title={modal === "title" ? "Ficha del título" : modal === "rate" ? "Tu valoración" : "Guardar en listas"} onClose={() => setModal(modal === "title" ? null : "title")} wide={modal === "title"}>
      {modal === "title" && <><div className="title-backdrop"><span>IMAGEN DE CABECERA</span><span className="backdrop-cross" /></div><div className="detail-heading"><Poster title={activeTitle} /><div><span className="mini-label">{KIND_LABELS[activeTitle.kind]} · {activeTitle.year}</span><h3>{activeTitle.name}</h3><p>{activeTitle.genre} · {activeTitle.duration}</p><div className="detail-rating"><Stars value={activeTitle.rating} /><strong>{formatRating(activeTitle.rating)} / 5</strong></div></div></div><div className="detail-actions"><button className="button primary" onClick={() => setModal("rate")}><Star size={16} />{activeTitle.rating ? "Editar nota" : "Puntuar"}</button><button className="button" onClick={() => setModal("save")}><ListPlus size={17} />Guardar</button><button className={`icon-button outlined ${activeTitle.favorite ? "selected" : ""}`} aria-label={activeTitle.favorite ? "Quitar de Favoritas" : "Añadir a Favoritas"} aria-pressed={activeTitle.favorite} onClick={() => toggleFavorite(activeTitle)}><Heart size={18} fill={activeTitle.favorite ? "currentColor" : "none"} /></button></div><h4>La historia</h4><p className="synopsis">{activeTitle.synopsis}</p><button className="watchlist-action" onClick={() => toggleWatchlist(activeTitle)}>{activeTitle.watchlist ? <Check size={18} /> : <Bookmark size={18} />}<span>{activeTitle.watchlist ? "En tu lista Por ver" : "Añadir a Por ver"}</span>{activeTitle.watchlist ? "Quitar" : <Plus size={17} />}</button>{activeTitle.seasonRatings.length > 0 && <div className="detail-seasons"><h4>Temporadas</h4>{activeTitle.seasonRatings.map((score, i) => <button key={i} onClick={() => setModal("rate")}><span>Temporada {i + 1}</span><span>{score ? `${formatRating(score)} ★` : "Sin puntuar"}</span><ChevronRight size={15} /></button>)}</div>}<p className="form-hint">Ficha y datos de ejemplo para explorar el wireframe.</p></>}
      {modal === "rate" && <><div className="modal-title-summary"><Poster title={activeTitle} small /><div><h3>{activeTitle.name}</h3><p>{activeTitle.year} · {KIND_LABELS[activeTitle.kind]}</p></div></div>{activeTitle.seasonRatings.length ? <><div className="average-rating"><span>Promedio de temporadas</span><strong>{formatRating(activeTitle.rating)} / 5</strong></div>{activeTitle.seasonRatings.map((score, i) => <div className="season-score" key={i}><h4>Temporada {i + 1}</h4><RatingInput label={`Temporada ${i + 1}`} value={score} onChange={rating => update({ type: "rate", id: activeTitle.id, season: i, rating })} /></div>)}</> : <RatingInput label="Mi puntuación" value={activeTitle.rating} onChange={rating => update({ type: "rate", id: activeTitle.id, rating })} />}<p className="form-hint">Toca la mitad izquierda de una estrella para elegir medias. También puedes usar el selector de nota.</p><button className="button primary full-width" onClick={() => setModal("title")}>Hecho <Check size={16} /></button></>}
      {modal === "save" && <><p className="form-hint">Elige dónde guardar «{activeTitle.name}».</p><div className="save-lists">{state.lists.map(list => <label key={list.id}><span className="list-small-icon"><List size={20} /></span><span><strong>{list.name}</strong><small>{list.titleIds.length} títulos</small></span><input type="checkbox" checked={list.titleIds.includes(activeTitle.id)} onChange={() => update({ type: "list-title", listId: list.id, titleId: activeTitle.id })} /></label>)}</div><button className="button primary full-width" onClick={() => setModal("title")}>Hecho <Check size={16} /></button></>}
    </Modal>}
    {modal === "create" && <Modal key="create" title="Nueva lista" onClose={() => setModal(null)}><CreateList state={state} onCreate={(name, description) => { const id = crypto.randomUUID(); update({ type: "create-list", id, name, description }); navigate(`lista/${id}`); notify("Lista creada"); }} /></Modal>}
    {modal === "reset" && <Modal key="reset" title="Restablecer la demo" onClose={() => setModal(null)}><p className="synopsis">Se restaurarán las notas, listas y preferencias de ejemplo de este navegador.</p><div className="form-actions"><button className="button" onClick={() => setModal(null)}>Cancelar</button><button className="button primary" onClick={() => { update({ type: "reset" }); navigate("inicio"); notify("Demo restablecida"); }}>Restablecer</button></div></Modal>}
  </div>;
}

function PageHeading({ eyebrow, title, description, action }: { eyebrow: string; title: string; description: string; action?: React.ReactNode }) {
  return <header className="page-heading"><div><span className="eyebrow">{eyebrow}</span><h1 tabIndex={-1}>{title}</h1><p>{description}</p></div>{action}</header>;
}
function SectionHeading({ title, action }: { title: string; action?: React.ReactNode }) { return <div className="section-heading"><h2>{title}</h2>{action}</div>; }
function SearchField({ value, onChange, placeholder }: { value: string; onChange: (value: string) => void; placeholder: string }) {
  return <div className="search-field"><Search size={18} /><input aria-label={placeholder.replace("…", "")} value={value} onChange={e => onChange(e.target.value)} placeholder={placeholder} />{value && <button type="button" className="icon-button" aria-label="Limpiar búsqueda" onClick={() => onChange("")}><X size={15} /></button>}</div>;
}
function TitleCard({ title, onOpen, onFavorite, onRate }: { title: Title; onOpen: () => void; onFavorite: () => void; onRate: () => void }) {
  return <article className="title-card"><div className="poster-wrapper"><button className="poster-button" aria-label={`Ver ficha de ${title.name}`} onClick={onOpen}><Poster title={title} /></button><button className={`favorite-button${title.favorite ? " is-favorite" : ""}`} aria-label={`${title.favorite ? "Quitar de" : "Añadir a"} Favoritas: ${title.name}`} aria-pressed={title.favorite} onClick={onFavorite}><Heart size={16} fill={title.favorite ? "currentColor" : "none"} /></button>{title.watchlist && <span className="watchlist-badge"><Bookmark size={10} />Por ver</span>}</div><button className="card-title" onClick={onOpen}>{title.name}</button><span className="card-meta">{title.year} <span>·</span> {KIND_LABELS[title.kind]}</span><button className="card-rating" aria-label={`Puntuar ${title.name}`} onClick={onRate}><Stars value={title.rating} /><span>{title.rating ? formatRating(title.rating) : "Puntuar"}</span></button></article>;
}
function ListCard({ list, titles, onOpen }: { list: UserList; titles: Title[]; onOpen: () => void }) {
  return <button className="list-card" onClick={onOpen}><span className="list-art">{list.titleIds.length ? list.titleIds.slice(0, 3).map(id => { const title = titles.find(t => t.id === id); return title && <Poster key={id} title={title} small />; }) : <ListPlus size={30} strokeWidth={1} />}</span><span className="list-card-info"><strong>{list.name}</strong><span>{list.titleIds.length} títulos {list.shared && <>· <Users size={12} /> Compartida</>}</span></span><ChevronRight size={17} /></button>;
}
function Discover({ titles, query, onQuery, filters, filterKind, onOpen, onFavorite, onRate }: { titles: Title[]; query: string; onQuery: (s: string) => void; filters: React.ReactNode; filterKind: MediaKind | "todos"; onOpen: (t: Title) => void; onFavorite: (t: Title) => void; onRate: (t: Title) => void }) {
  const [tab, setTab] = useState("you");
  const selection = tab === "trending" ? [...titles].reverse() : titles.filter(t => !t.rating);
  const results = filterTitles(query ? titles : selection, query, filterKind);
  const featured = titles.find(t => t.id === "perfect-days")!;
  return <><PageHeading eyebrow="ALGO NUEVO TE ESPERA" title="Descubrir" description="Tu próxima gran historia empieza aquí." /><SearchField value={query} onChange={onQuery} placeholder="Buscar películas, series o anime…" />{!query && <><div className="discover-tabs" role="group" aria-label="Recomendaciones">{[{ id: "you", label: "Para ti" }, { id: "trending", label: "Tendencias" }].map(t => <button key={t.id} aria-pressed={tab === t.id} onClick={() => setTab(t.id)} className={tab === t.id ? "active" : ""}>{t.label}</button>)}</div>{tab === "you" && <button className="featured-title" onClick={() => onOpen(featured)}><Poster title={featured} /><span><span className="mini-label"><Sparkles size={13} />UNA HISTORIA PARA HOY</span><strong>{featured.name}</strong><span className="featured-meta">2023 · Drama · 124 min</span><span className="featured-description">La belleza de las pequeñas cosas, un día a la vez.</span><span className="featured-cta">Ver ficha <ArrowRight size={16} /></span></span></button>}</> }<section className="section"><SectionHeading title={query ? `Resultados (${results.length})` : tab === "trending" ? "En el radar" : "Te podría gustar"} action={<SlidersHorizontal size={16} className="muted" />} />{filters}{results.length ? <div className="title-grid">{results.map(title => <TitleCard key={title.id} title={title} onOpen={() => onOpen(title)} onFavorite={() => onFavorite(title)} onRate={() => onRate(title)} />)}</div> : <EmptyState title="Sin resultados" text="Prueba con otro nombre o selecciona otro tipo de título." action={<button className="button" onClick={() => onQuery("")}>Limpiar búsqueda</button>} />}</section></>;
}

function Calendar({ titles, onOpen }: { titles: Title[]; onOpen: (t: Title) => void }) {
  const [month, setMonth] = useState({ year: 2026, month: 10 });
  const [selected, setSelected] = useState("2026-11-30");
  const days = new Date(month.year, month.month + 1, 0).getDate();
  const offset = (new Date(month.year, month.month, 1).getDay() + 6) % 7;
  const dateId = (day: number) => `${month.year}-${String(month.month + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
  const events = CALENDAR_EVENTS.filter(e => e.date === selected);
  const monthName = new Intl.DateTimeFormat("es", { month: "long", year: "numeric" }).format(new Date(month.year, month.month, 1));
  function shift(n: number) { const date = new Date(month.year, month.month + n, 1); setMonth({ year: date.getFullYear(), month: date.getMonth() }); setSelected(`${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-01`); }
  return <><PageHeading eyebrow="TUS PRÓXIMOS EPISODIOS" title="Calendario" description="Un vistazo a lo que viene." /><p className="calendar-note"><CalendarDays size={15} />Fechas de ejemplo del wireframe</p><section className="calendar-panel"><div className="calendar-heading"><h2>{monthName}</h2><div><button className="icon-button" aria-label="Mes anterior" onClick={() => shift(-1)}><ChevronLeft size={19} /></button><button className="icon-button" aria-label="Mes siguiente" onClick={() => shift(1)}><ChevronRight size={19} /></button></div></div><div className="calendar-grid">{["L", "M", "X", "J", "V", "S", "D"].map((d, i) => <span className="weekday" key={i}>{d}</span>)}{Array.from({ length: offset }, (_, i) => <span key={`blank-${i}`} />)}{Array.from({ length: days }, (_, i) => i + 1).map(day => { const date = dateId(day); return <button key={date} className={`calendar-day${selected === date ? " selected" : ""}`} aria-pressed={selected === date} aria-label={`${day} de ${monthName}${CALENDAR_EVENTS.some(e => e.date === date) ? ", con estreno de ejemplo" : ""}`} onClick={() => setSelected(date)}><span>{day}</span>{CALENDAR_EVENTS.some(e => e.date === date) && <i />}</button>; })}</div></section><section className="section"><SectionHeading title={`Agenda · ${Number(selected.slice(-2))} de ${new Intl.DateTimeFormat("es", { month: "long" }).format(new Date(`${selected}T12:00:00`))}`} action={<span className="muted">{events.length} {events.length === 1 ? "estreno" : "estrenos"}</span>} />{events.length ? events.map(event => { const title = titles.find(t => t.id === event.titleId)!; return <button className="agenda-item" key={event.date} onClick={() => onOpen(title)}><span className="agenda-time">{event.time}</span><Poster title={title} small /><span><strong>{title.name}</strong><small>{event.episode} · {KIND_LABELS[title.kind]}</small></span><ArrowRight size={17} /></button>; }) : <EmptyState title="Un día sin estrenos" text="Elige una fecha marcada para ver un estreno de ejemplo." />}</section></>;
}

function Configuration({ state, onBack, onSave, onReset, onSignOut }: { state: DemoState; onBack: () => void; onSave: (value: Partial<DemoState["preferences"]>) => void; onReset: () => void; onSignOut: () => void }) {
  return <><button className="back-link" onClick={onBack}><ArrowLeft size={16} />Volver al perfil</button><PageHeading eyebrow="A TU MANERA" title="Configuración" description="Lo esencial para hacer Astra tuya." /><section className="settings-panel"><div className="settings-panel-heading"><UserRound size={19} /><h2>Tu perfil</h2></div><label className="field">Nombre<input value={state.preferences.name} maxLength={40} required autoComplete="name" readOnly /></label><label className="field">Usuario<span className="username-input"><span aria-hidden="true">@</span><input aria-label="Usuario" value={state.preferences.username} minLength={3} maxLength={20} required autoComplete="username" autoCapitalize="none" readOnly /></span></label><p className="form-hint">La edición del perfil estará disponible próximamente.</p></section><section className="settings-panel"><div className="settings-panel-heading"><Sun size={19} /><h2>Apariencia</h2></div><div className="setting-row"><div><strong>Tema</strong><p>Dos opciones, la misma colección.</p></div><div className="theme-options" role="group" aria-label="Tema">{[{ id: "light", label: "Claro", icon: Sun }, { id: "dark", label: "Oscuro", icon: Moon }].map(({ id, label, icon: Icon }) => <button key={id} type="button" aria-pressed={state.preferences.theme === id} onClick={() => onSave({ theme: id as "light" | "dark" })}><Icon size={15} />{label}</button>)}</div></div><label className="setting-row"><span><strong>Reducir movimiento</strong><span className="setting-description">Transiciones más discretas.</span></span><input className="switch" type="checkbox" role="switch" checked={state.preferences.reducedMotion} onChange={e => onSave({ reducedMotion: e.target.checked })} /></label></section><section className="settings-panel demo-settings"><div className="settings-panel-heading"><Grid2X2 size={19} /><h2>Acerca de esta demo</h2></div><p>Este es el primer wireframe de Astra. Las notas, listas y preferencias se guardan solo en este navegador.</p><div className="demo-version"><span>Versión</span><span>Wireframe 0.1</span></div><button type="button" className="text-button" onClick={onReset}>Restablecer datos de ejemplo <ArrowRight size={15} /></button></section><button className="signout-button" onClick={onSignOut}><LogOut size={17} />Cerrar sesión</button></>;
}

function CreateList({ state, onCreate }: { state: DemoState; onCreate: (name: string, description: string) => void }) {
  const [name, setName] = useState(""); const [description, setDescription] = useState(""); const [error, setError] = useState("");
  function submit(e: FormEvent) { e.preventDefault(); if (!name.trim()) { setError("Dale un nombre a tu lista."); return; } if (state.lists.some(l => normalize(l.name) === normalize(name))) { setError("Ya tienes una lista con ese nombre."); return; } onCreate(name.trim(), description); }
  return <form onSubmit={submit}><p className="form-hint">Agrupa historias para cualquier momento.</p><label className="field">Nombre de la lista<input value={name} onChange={e => setName(e.target.value)} maxLength={50} placeholder="Por ejemplo, para una tarde de lluvia" required autoFocus /></label><label className="field">Descripción <span className="optional">Opcional</span><textarea value={description} onChange={e => setDescription(e.target.value)} maxLength={160} placeholder="¿Qué historias guardarás aquí?" rows={3} /></label>{error && <p className="form-error" role="alert">{error}</p>}<button className="button primary full-width" type="submit"><Plus size={16} />Crear lista</button></form>;
}

function SessionPanel({ name, onBack, onSignOut }: { name: string; onBack: () => void; onSignOut: () => void }) {
  return <main className="login-page"><div className="login-card"><span className="login-symbol" aria-hidden="true">✦</span><h1>Tu sesión</h1><p>Has iniciado sesión como {name}.</p><button className="button primary full-width" onClick={onBack}>Volver a mi colección <ArrowRight size={16} /></button><button className="text-button login-switch" onClick={onSignOut}>Cerrar sesión</button></div></main>;
}
