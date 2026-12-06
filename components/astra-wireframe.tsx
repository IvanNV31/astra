"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { ArrowLeft, ArrowRight, CalendarDays, Check, ChevronRight, Compass, Grid2X2, Home, List, LogOut, Moon, Settings, Sun, UserRound, X } from "lucide-react";
import { dispatch, getSnapshot, serverState, subscribe } from "@/lib/demo-store";
import { type Action, type DemoState } from "@/lib/wireframe-state";
import { Modal } from "./ui";
import { AccountProfile } from "./account-profile";
import { profileInitials } from "@/lib/profile-initials";
import { PersonalCollection, usePersonalCollection } from "./personal-collection";
import { PersonalCalendar } from "./personal-calendar";
import { CatalogRecommendations, CatalogSearch } from "./catalog-search";
import { CatalogSearchController } from "@/lib/catalog-search";
import { CatalogRequestError, requestCatalog } from "@/lib/catalog-client";
import { getSupabaseClient } from "@/lib/supabase-client";

const NAV = [
  { id: "inicio", label: "Inicio", icon: Home },
  { id: "listas", label: "Mis listas", icon: List },
  { id: "calendario", label: "Calendario", icon: CalendarDays },
  { id: "descubrir", label: "Descubrir", icon: Compass },
  { id: "perfil", label: "Perfil", icon: UserRound },
];
const EXTRA_VIEWS = ["configuracion", "por-ver", "favoritas", "viendo", "recomendaciones", "login"];
const VIEW_LABELS: Record<string, string> = { inicio: "Inicio", listas: "Mis listas", calendario: "Calendario", descubrir: "Descubrir", perfil: "Perfil", configuracion: "Configuración", "por-ver": "Por ver", favoritas: "Favoritas", viendo: "Viendo", recomendaciones: "Recomendaciones", login: "Acceso" };
function readView() {
  let hash: string;
  try { hash = decodeURIComponent(window.location.hash.slice(1)); } catch { return "inicio"; }
  return [...NAV.map(n => n.id), ...EXTRA_VIEWS].includes(hash) || hash.startsWith("lista/") ? hash : "inicio";
}
function subscribeView(notify: () => void) {
  window.addEventListener("hashchange", notify); window.addEventListener("popstate", notify);
  return () => { window.removeEventListener("hashchange", notify); window.removeEventListener("popstate", notify); };
}
type ModalName = "views" | null;

export default function AstraWireframe({ onSignOut }: { onSignOut: () => void }) {
  const state = useSyncExternalStore(subscribe, getSnapshot, () => serverState);
  const view = useSyncExternalStore(subscribeView, readView, () => "inicio");
  const [modal, setModal] = useState<ModalName>(null);
  const [notice, setNotice] = useState("");
  const [catalog] = useState(() => new CatalogSearchController((request, signal) => {
    const client = getSupabaseClient();
    if (!client) return Promise.reject(new CatalogRequestError());
    return requestCatalog(client, request, signal);
  }));
  useEffect(() => () => catalog.dispose(), [catalog]);
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const mainRef = useRef<HTMLElement>(null);
  const { state: collection } = usePersonalCollection();
  const listName = view.startsWith("lista/") ? collection.lists.find(list => `lista/${list.id}` === view)?.name : undefined;
  const navActive = view.startsWith("lista/") || ["favoritas", "por-ver"].includes(view) ? "listas"
    : view === "viendo" ? "inicio" : view === "recomendaciones" ? "descubrir" : view === "configuracion" ? "perfil" : view;
  const pageLabel = listName ?? VIEW_LABELS[view] ?? "Lista";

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
  return <div className="astra" data-surface="account" data-theme={state.preferences.theme} data-reduced-motion={state.preferences.reducedMotion}>
    <a href="#main-content" className="skip-link" onClick={e => { e.preventDefault(); mainRef.current?.focus(); }}>Saltar al contenido</a>
    {view === "login" ? <SessionPanel name={state.preferences.name} onBack={() => navigate("inicio")} onSignOut={onSignOut} /> : <>
      <aside className="sidebar"><a href="#inicio" className="brand" onClick={e => { e.preventDefault(); navigate("inicio"); }}><span className="brand-symbol">✦</span><span>Astra<span className="brand-subtitle">Tu universo de historias</span></span></a>
        <span className="sidebar-label">MI ESPACIO</span>
        <nav className="desktop-nav" aria-label="Navegación principal">{NAV.map(({ id, label, icon: Icon }) => <button key={id} aria-current={navActive === id ? "page" : undefined} onClick={() => navigate(id)}><Icon size={20} strokeWidth={1.6} />{label}</button>)}</nav>
        <div className="sidebar-bottom"><button className="settings-link" onClick={() => navigate("configuracion")} aria-current={view === "configuracion" ? "page" : undefined}><Settings size={19} />Configuración</button><button className="settings-link" onClick={onSignOut}><LogOut size={18} />Cerrar sesión</button><div className="sidebar-profile"><span className="avatar" aria-hidden="true">{profileInitials(state.preferences.name)}</span><span><strong>{state.preferences.name}</strong><small>@{state.preferences.username}</small></span><span className="demo-dot" title="Sesión iniciada" /></div><span className="wireframe-label">ASTRA<span>{view === "descubrir" ? "CATÁLOGO" : "CUENTA PERSONAL"}</span></span></div>
      </aside>
      <div className="workspace"><header className="topbar"><div className="mobile-brand"><span aria-hidden="true">✦</span> Astra</div><div className="breadcrumb">Mi espacio <ChevronRight size={13} /><span>{pageLabel}</span></div><div className="topbar-actions"><button className="index-button" onClick={() => setModal("views")}><Grid2X2 size={16} /><span>Vistas</span></button><button className="icon-button" aria-label="Abrir configuración" onClick={() => navigate("configuracion")}><Settings size={19} /></button></div></header>
        <div className="content-layout"><main id="main-content" ref={mainRef} className="main-content" tabIndex={-1}>
          {(view === "inicio" || view === "listas" || view.startsWith("lista/") || ["por-ver", "favoritas", "viendo"].includes(view)) && <PersonalCollection view={view} name={state.preferences.name} navigate={navigate} />}
          {view === "descubrir" && <CatalogSearch controller={catalog} onRecommendations={() => navigate("recomendaciones")} />}
          {view === "recomendaciones" && <CatalogRecommendations onBack={() => navigate("descubrir")} />}
          {view === "calendario" && <PersonalCalendar navigate={navigate} />}
          {view === "perfil" && <AccountProfile name={state.preferences.name} username={state.preferences.username} onSettings={() => navigate("configuracion")} onDiscover={() => navigate("descubrir")} onSignOut={onSignOut} />}
          {view === "configuracion" && <Configuration state={state} onBack={() => navigate("perfil")} onSave={value => update({ type: "preferences", value }, "Configuración guardada")} onSignOut={onSignOut} />}
          <footer className="page-footer"><span>✦ Astra</span><span>Tu universo de historias</span></footer>
        </main>
        </div>
      </div>
      <nav className="bottom-nav" aria-label="Navegación móvil">{NAV.map(({ id, label, icon: Icon }) => <button key={id} aria-current={navActive === id ? "page" : undefined} onClick={() => navigate(id)}>{id === "perfil" ? <span className="nav-avatar" aria-hidden="true">{profileInitials(state.preferences.name)}</span> : <Icon size={21} strokeWidth={1.6} />}<span>{label}</span></button>)}</nav>
    </>}
    {notice && <div className="toast" role="status"><Check size={16} /><span>{notice}</span><button onClick={() => setNotice("")} aria-label="Cerrar aviso"><X size={15} /></button></div>}
    {modal === "views" && <Modal key="views" title="Vistas del wireframe" onClose={() => setModal(null)}><p className="form-hint">Primer corte: pantallas principales y configuración simple.</p><div className="view-index">{[...NAV.map(n => n.id), "por-ver", "favoritas", "viendo", "recomendaciones", "configuracion", "login"].map(id => <button key={id} onClick={() => navigate(id)}><span>{VIEW_LABELS[id]}</span><ArrowRight size={15} /></button>)}</div><p className="form-hint">Las fichas se abren al tocar un título. Desde ellas puedes puntuar y guardar en listas.</p></Modal>}
  </div>;
}

function PageHeading({ eyebrow, title, description, action }: { eyebrow: string; title: string; description: string; action?: React.ReactNode }) {
  return <header className="page-heading"><div><span className="eyebrow">{eyebrow}</span><h1 tabIndex={-1}>{title}</h1><p>{description}</p></div>{action}</header>;
}
function Configuration({ state, onBack, onSave, onSignOut }: { state: DemoState; onBack: () => void; onSave: (value: Partial<DemoState["preferences"]>) => void; onSignOut: () => void }) {
  return <><button className="back-link" onClick={onBack}><ArrowLeft size={16} />Volver al perfil</button><PageHeading eyebrow="A TU MANERA" title="Configuración" description="Lo esencial para hacer Astra tuya." /><section className="settings-panel"><div className="settings-panel-heading"><UserRound size={19} /><h2>Tu perfil</h2></div><label className="field">Nombre<input value={state.preferences.name} maxLength={40} required autoComplete="name" readOnly /></label><label className="field">Usuario<span className="username-input"><span aria-hidden="true">@</span><input aria-label="Usuario" value={state.preferences.username} minLength={3} maxLength={20} required autoComplete="username" autoCapitalize="none" readOnly /></span></label><p className="form-hint">La edición del perfil estará disponible próximamente.</p></section><section className="settings-panel"><div className="settings-panel-heading"><Sun size={19} /><h2>Apariencia</h2></div><div className="setting-row"><div><strong>Tema</strong><p>Dos opciones, la misma colección.</p></div><div className="theme-options" role="group" aria-label="Tema">{[{ id: "light", label: "Claro", icon: Sun }, { id: "dark", label: "Oscuro", icon: Moon }].map(({ id, label, icon: Icon }) => <button key={id} type="button" aria-pressed={state.preferences.theme === id} onClick={() => onSave({ theme: id as "light" | "dark" })}><Icon size={15} />{label}</button>)}</div></div><label className="setting-row"><span><strong>Reducir movimiento</strong><span className="setting-description">Transiciones más discretas.</span></span><input className="switch" type="checkbox" role="switch" checked={state.preferences.reducedMotion} onChange={e => onSave({ reducedMotion: e.target.checked })} /></label></section><button className="signout-button" onClick={onSignOut}><LogOut size={17} />Cerrar sesión</button></>;
}

function SessionPanel({ name, onBack, onSignOut }: { name: string; onBack: () => void; onSignOut: () => void }) {
  return <main className="login-page"><div className="login-card"><span className="login-symbol" aria-hidden="true">✦</span><h1>Tu sesión</h1><p>Has iniciado sesión como {name}.</p><button className="button primary full-width" onClick={onBack}>Volver a mi colección <ArrowRight size={16} /></button><button className="text-button login-switch" onClick={onSignOut}>Cerrar sesión</button></div></main>;
}
