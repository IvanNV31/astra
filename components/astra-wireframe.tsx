"use client";

import { useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { ArrowRight, CalendarDays, Check, Compass, Grid2X2, Home, List, UserRound, X } from "lucide-react";
import { dispatch, getSnapshot, serverState, subscribe } from "@/lib/demo-store";
import { type Action, type DemoState } from "@/lib/wireframe-state";
import { Avatar, Modal } from "./ui";
import { AuthShell } from "./auth-shell";
import loginStyles from "./login.module.css";
import { InstallGuide } from "./install-guide";
import { DesktopSidePanel } from "./desktop-side-panel";
import { runThemeWipe, type ThemePoint } from "@/lib/theme-wipe";
import { AccountProfile } from "./account-profile";
import { PersonalCollection } from "./personal-collection";
import { PersonalCalendar } from "./personal-calendar";
import { CatalogRecommendations, CatalogSearch, CatalogSearchBar } from "./catalog-search";
import { SearchBar } from "./search-bar";
import { CatalogSearchController } from "@/lib/catalog-search";
import { CatalogRequestError, requestCatalog } from "@/lib/catalog-client";
import { getSupabaseClient } from "@/lib/supabase-client";

const NAV = [
  { id: "inicio", label: "Inicio", icon: Home },
  { id: "listas", label: "Listas", icon: List },
  { id: "calendario", label: "Calendario", icon: CalendarDays },
  { id: "descubrir", label: "Descubrir", icon: Compass },
  { id: "perfil", label: "Perfil", icon: UserRound },
];
const EXTRA_VIEWS = ["configuracion", "por-ver", "favoritas", "viendo", "recomendaciones", "login"];
const VIEW_LABELS: Record<string, string> = { inicio: "Inicio", listas: "Listas", calendario: "Calendario", descubrir: "Descubrir", perfil: "Perfil", configuracion: "Configuración", "por-ver": "Por ver", favoritas: "Favoritas", viendo: "Viendo", recomendaciones: "Recomendaciones", login: "Acceso" };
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
  const [listQuery, setListQuery] = useState({ view: "", value: "" });
  const cardQuery = listQuery.view === view ? listQuery.value : "";
  const searchHeader = view === "descubrir" || ["favoritas", "por-ver", "viendo"].includes(view);
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const mainRef = useRef<HTMLElement>(null);
  const navActive = view.startsWith("lista/") || ["favoritas", "por-ver"].includes(view) ? "listas"
    : view === "viendo" ? "inicio" : view === "recomendaciones" ? "descubrir" : view === "configuracion" ? "perfil" : view;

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
  useEffect(() => {
    const root = document.documentElement;
    root.dataset.theme = state.preferences.theme;
    root.dataset.astraReduceMotion = String(state.preferences.reducedMotion);
    return () => { root.dataset.theme = "light"; root.dataset.astraReduceMotion = "false"; };
  }, [state.preferences.theme, state.preferences.reducedMotion]);
  const home = view === "inicio";
  return <div className="astra astra-safe-shell" data-surface="account" data-theme={state.preferences.theme} data-reduced-motion={state.preferences.reducedMotion}>
    <a href="#main-content" className="skip-link" onClick={e => { e.preventDefault(); mainRef.current?.focus(); }}>Saltar al contenido</a>
    {view === "login" ? <SessionPanel name={state.preferences.name} onBack={() => navigate("inicio")} onSignOut={onSignOut} /> : <>
      {home && <header className="astra-shell-header">
        <BrandStars /><a href="#inicio" className="astra-brand" onClick={e => { e.preventDefault(); navigate("inicio"); }}>
          <span className="astra-brand-tile"><span className="astra-logo-img" aria-hidden="true" /></span>
          <span className="astra-brand-wordmark">Astra</span>
        </a>
        <span className="astra-shell-spacer" />
        <button type="button" className="astra-pressable astra-icon-btn" aria-label="Vistas" title="Vistas" onClick={() => setModal("views")}><Grid2X2 size={17} /></button>
      </header>}
      {searchHeader && <header className="astra-shell-header">
        {view === "descubrir" ? <CatalogSearchBar controller={catalog} />
          : <SearchBar value={cardQuery} onChange={value => setListQuery({ view, value })} placeholder="Buscar en tu lista…" />}
      </header>}
      <main id="main-content" ref={mainRef} className={`astra-main${home ? " astra-home" : view === "calendario" ? " astra-calendar-main" : ""}`} tabIndex={-1}>
        <div className="astra-page-content" key={view}>
          {(home || view === "listas" || view.startsWith("lista/") || ["por-ver", "favoritas", "viendo"].includes(view)) && <PersonalCollection view={view} name={state.preferences.name} query={cardQuery}
            onQuery={value => setListQuery({ view, value })} navigate={navigate} />}
          {view === "descubrir" && <CatalogSearch controller={catalog} onRecommendations={() => navigate("recomendaciones")} />}
          {view === "recomendaciones" && <CatalogRecommendations onBack={() => navigate("descubrir")} />}
          {view === "calendario" && <PersonalCalendar navigate={navigate} />}
          {view === "perfil" && <AccountProfile name={state.preferences.name} username={state.preferences.username} onSettings={() => navigate("configuracion")} onViews={() => setModal("views")} onOpenFavorites={() => navigate("favoritas")} onOpenTitle={() => navigate("inicio")} />}
          {view === "configuracion" && <Configuration state={state} onBack={() => navigate("perfil")} onSave={value => update({ type: "preferences", value }, "Configuración guardada")} onSignOut={onSignOut} />}
        </div>
      </main>
      <AstraTabBar active={navActive} name={state.preferences.name} onChange={navigate} />
      <DesktopSidePanel onOpenCalendar={() => navigate("calendario")} />
    </>}
    {notice && <div className="toast" role="status"><Check size={16} /><span>{notice}</span><button onClick={() => setNotice("")} aria-label="Cerrar aviso"><X size={15} /></button></div>}
    {modal === "views" && <Modal key="views" title="Vistas" onClose={() => setModal(null)}>
      <p className="astra-sheet-sub">Índice de revisión: abre cualquier pantalla implementada.</p>
      <div className="astra-sheet-rows">{[...NAV.map(n => n.id), "por-ver", "favoritas", "viendo", "recomendaciones", "configuracion", "login"].map(id =>
        <button key={id} type="button" className="astra-sheet-row" onClick={() => navigate(id)}>
          <span className="astra-sheet-row-info"><strong>{VIEW_LABELS[id]}</strong></span><ArrowRight size={16} aria-hidden="true" />
        </button>)}</div>
      <p className="astra-sheet-sub">Las fichas se abren al tocar un título. Desde ellas puedes puntuar y guardar en listas.</p>
    </Modal>}
  </div>;
}

const STAR_POSITIONS: [string, number, number, string?, string?][] = [
  ["2%", 2, 7], ["11%", 22, 5, "var(--accent)", "1s"], ["19%", -2, 6, undefined, "1.4s"], ["28%", 12, 5, "var(--accent)", ".6s"],
  ["37%", 3, 11, undefined, ".3s"], ["46%", 26, 6, undefined, "1.1s"], ["55%", -1, 5, "var(--accent)", "1.8s"], ["64%", 16, 8, undefined, ".9s"],
  ["73%", 4, 6, undefined, "1.5s"], ["82%", 24, 5, "var(--accent)", ".5s"], ["91%", 6, 9, undefined, "1.2s"], ["97%", 22, 6, undefined, ".7s"],
];
function BrandStars() {
  return <div className="astra-brand-stars" aria-hidden="true">{STAR_POSITIONS.map(([left, top, size, color, delay]) =>
    <i key={left} style={{ left, top, fontSize: size, color, animationDelay: delay }} />)}</div>;
}

const NAV_ICONS: Record<string, ReactNode> = {
  inicio: <path d="m3 10 9-7 9 7v9a2 2 0 0 1-2 2h-4v-7H9v7H5a2 2 0 0 1-2-2z" />,
  listas: <path d="M9 6h11M9 12h11M9 18h11M4 6h.01M4 12h.01M4 18h.01" />,
  calendario: <><rect x="3" y="4.5" width="18" height="16.5" rx="2.5" /><line x1="3" y1="9.5" x2="21" y2="9.5" /><line x1="8" y1="2.5" x2="8" y2="6.5" /><line x1="16" y1="2.5" x2="16" y2="6.5" /></>,
  descubrir: <><circle cx="12" cy="12" r="9" /><path d="m15.5 8.5-2 5-5 2 2-5z" /></>,
  perfil: <><circle cx="12" cy="12" r="9" /><circle cx="12" cy="9.5" r="2.6" /><path d="M6.5 18.5a5.5 5.5 0 0 1 11 0" /></>,
};
function AstraTabBar({ active, name, onChange }: { active: string; name: string; onChange: (view: string) => void }) {
  return <nav className="astra-tab-bar" data-all-labels="false" aria-label="Navegación principal">
    <span className="astra-nav-brand" aria-hidden="true"><span className="astra-logo-img" style={{ width: 46, height: 46 }} /></span>
    {NAV.map(({ id, label }) => <button key={id} type="button" className="astra-nav-button" aria-label={label} title={label}
      aria-current={active === id ? "page" : undefined} onClick={() => onChange(id)}>
      <span className="astra-nav-icon">{id === "perfil"
        ? <span className="astra-nav-avatar"><Avatar name={name} size={22} /></span>
        : <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" strokeLinecap="round" aria-hidden="true">{NAV_ICONS[id]}</svg>}</span>
      <span className="astra-nav-label">{label}</span>
    </button>)}
  </nav>;
}

function SettingsToggle({ label, hint, checked, onChange }: { label: string; hint: string; checked: boolean; onChange: (checked: boolean, point: ThemePoint | null) => void }) {
  const point = useRef<ThemePoint | null>(null);
  return <label className="astra-settings-toggle" onPointerDown={event => { point.current = { x: event.clientX, y: event.clientY }; }}>
    <span><span className="astra-settings-toggle-label">{label}</span><span className="astra-settings-toggle-hint">{hint}</span></span>
    <span className="astra-settings-switch" data-checked={checked} aria-hidden="true"><span /></span>
    <input type="checkbox" role="switch" aria-label={label} checked={checked} onChange={event => { onChange(event.target.checked, point.current); point.current = null; }} />
  </label>;
}

function Configuration({ state, onBack, onSave, onSignOut }: { state: DemoState; onBack: () => void; onSave: (value: Partial<DemoState["preferences"]>) => void; onSignOut: () => void }) {
  return <div className="astra-options">
    <button type="button" className="astra-pressable astra-back-pill" onClick={onBack}>
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M15 5l-7 7 7 7" /></svg>
      Volver al perfil
    </button>
    <h1 className="astra-screen-title" tabIndex={-1}>Opciones</h1>
    <section className="astra-option-card">
      <div className="px-optlabel astra-option-label">Tu perfil</div>
      <label className="field">Nombre<input value={state.preferences.name} maxLength={40} required autoComplete="name" readOnly /></label>
      <label className="field">Usuario<span className="username-input"><span aria-hidden="true">@</span><input aria-label="Usuario" value={state.preferences.username} minLength={3} maxLength={20} required autoComplete="username" autoCapitalize="none" readOnly /></span></label>
      <p className="form-hint">La edición del perfil estará disponible próximamente.</p>
    </section>
    <section className="astra-option-card">
      <div className="px-optlabel astra-option-label">Apariencia</div>
      <SettingsToggle label="Modo oscuro" hint="Cambia entre el tema claro y oscuro de Astra." checked={state.preferences.theme === "dark"}
        onChange={(checked, point) => runThemeWipe(checked, point, () => onSave({ theme: checked ? "dark" : "light" }))} />
    </section>
    <section className="astra-option-card">
      <div className="px-optlabel astra-option-label">Accesibilidad</div>
      <SettingsToggle label="Reducir movimiento" hint="Detiene las animaciones decorativas y acorta las transiciones de Astra." checked={state.preferences.reducedMotion}
        onChange={checked => onSave({ reducedMotion: checked })} />
    </section>
    <section className="astra-option-card" aria-labelledby="install-heading">
      <div className="px-optlabel astra-option-label" id="install-heading">Instalar la app</div>
      <InstallGuide />
    </section>
    <button type="button" className="astra-option-row astra-pressable" data-danger="true" onClick={onSignOut}>
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" /><path d="M16 17l5-5-5-5" /><path d="M21 12H9" /></svg>
      <span>Cerrar sesión</span>
    </button>
  </div>;
}

function SessionPanel({ name, onBack, onSignOut }: { name: string; onBack: () => void; onSignOut: () => void }) {
  return <AuthShell>
    <section className={loginStyles.form} aria-labelledby="session-title">
      <h2 id="session-title" tabIndex={-1}>Tu sesión</h2>
      <p className={loginStyles.formIntro}>Has iniciado sesión como {name}.</p>
      <button type="button" className={loginStyles.primary} onClick={onBack}>Volver a mi colección</button>
      <button type="button" className={loginStyles.secondary} onClick={onSignOut}>Cerrar sesión</button>
    </section>
  </AuthShell>;
}
