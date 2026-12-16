"use client";

import { Fragment, useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { CalendarDays, Check, Compass, Home, List, UserRound, X } from "lucide-react";
import { dispatch, getSnapshot, serverState, subscribe } from "@/lib/demo-store";
import { type Action } from "@/lib/wireframe-state";
import { AuthShell } from "./auth-shell";
import loginStyles from "./login.module.css";
import { DesktopSidePanel } from "./desktop-side-panel";
import { OwnAvatar } from "./profile-editor";
import { Configuration, SETTINGS_SCREENS, type SettingsScreen } from "./settings-screen";
import { NotificationBell } from "./notification-center";
import { useDevicePreferences, useT } from "./i18n";
import { catalogLanguageNow } from "@/lib/device-preferences";
import { AccountProfile } from "./account-profile";
import { PersonalCollection, PersonalNoticeToast } from "./personal-collection";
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
const EXTRA_VIEWS = ["configuracion", ...SETTINGS_SCREENS.map(screen => `configuracion/${screen}`), "por-ver", "favoritas", "viendo", "recomendaciones", "login"];
function readView() {
  let hash: string;
  try { hash = decodeURIComponent(window.location.hash.slice(1)); } catch { return "inicio"; }
  return [...NAV.map(n => n.id), ...EXTRA_VIEWS].includes(hash) || hash.startsWith("lista/") ? hash : "inicio";
}
function subscribeView(notify: () => void) {
  window.addEventListener("hashchange", notify); window.addEventListener("popstate", notify);
  return () => { window.removeEventListener("hashchange", notify); window.removeEventListener("popstate", notify); };
}

export default function AstraWireframe({ onSignOut }: { onSignOut: () => void }) {
  const state = useSyncExternalStore(subscribe, getSnapshot, () => serverState);
  const view = useSyncExternalStore(subscribeView, readView, () => "inicio");
  const { t } = useT();
  const [notice, setNotice] = useState("");
  const [catalog] = useState(() => new CatalogSearchController((request, signal) => {
    const client = getSupabaseClient();
    if (!client) return Promise.reject(new CatalogRequestError());
    return requestCatalog(client, { ...request, language: catalogLanguageNow() }, signal);
  }));
  useEffect(() => () => catalog.dispose(), [catalog]);
  // Descubrir se prepara en segundo plano al entrar, para que la pestaña abra ya con títulos.
  useEffect(() => {
    const warm = () => catalog.browseIfIdle();
    if (typeof requestIdleCallback === "function") { const handle = requestIdleCallback(warm, { timeout: 2500 }); return () => cancelIdleCallback(handle); }
    const timer = setTimeout(warm, 1200); return () => clearTimeout(timer);
  }, [catalog]);
  const [listQuery, setListQuery] = useState({ view: "", value: "" });
  const cardQuery = listQuery.view === view ? listQuery.value : "";
  const searchHeader = view === "descubrir" || ["favoritas", "por-ver", "viendo"].includes(view);
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const mainRef = useRef<HTMLElement>(null);
  const navActive = view.startsWith("lista/") || ["favoritas", "por-ver"].includes(view) ? "listas"
    : view === "viendo" ? "inicio" : view === "recomendaciones" ? "descubrir" : view.startsWith("configuracion") ? "perfil" : view;

  useEffect(() => {
    // Al cambiar de pantalla el foco va a su título, salvo que la persona ya lo haya movido
    // dentro de la pantalla nueva antes de este fotograma: quitárselo haría que su Enter cayera
    // en el título (p. ej. «Cerrar sesión» en un móvil lento).
    const before = document.activeElement;
    const frame = requestAnimationFrame(() => {
      const active = document.activeElement;
      if (active && active !== before && active !== document.body && mainRef.current?.contains(active)) return;
      mainRef.current?.querySelector<HTMLElement>("h1")?.focus({ preventScroll: true });
    });
    return () => cancelAnimationFrame(frame);
  }, [view]);
  useEffect(() => {
    const closeOverlays = () => setNotice("");
    window.addEventListener("popstate", closeOverlays); window.addEventListener("hashchange", closeOverlays);
    return () => { window.removeEventListener("popstate", closeOverlays); window.removeEventListener("hashchange", closeOverlays); };
  }, []);

  function navigate(next: string) {
    setNotice("");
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
    if (!saved) notify(t("El navegador no permite guardar. Los cambios durarán esta sesión."));
    else if (message) notify(t(message));
  }
  useEffect(() => {
    const root = document.documentElement;
    root.dataset.theme = state.preferences.theme;
    root.dataset.astraReduceMotion = String(state.preferences.reducedMotion);
    return () => { root.dataset.theme = "light"; root.dataset.astraReduceMotion = "false"; };
  }, [state.preferences.theme, state.preferences.reducedMotion]);
  const home = view === "inicio";
  return <div className="astra astra-safe-shell" data-surface="account" data-theme={state.preferences.theme} data-reduced-motion={state.preferences.reducedMotion}>
    <a href="#main-content" className="skip-link" onClick={e => { e.preventDefault(); mainRef.current?.focus(); }}>{t("Saltar al contenido")}</a>
    {view === "login" ? <SessionPanel name={state.preferences.name} onBack={() => navigate("inicio")} onSignOut={onSignOut} /> : <>
      {home && <header className="astra-shell-header astra-home-header">
        <BrandStars /><a href="#inicio" className="astra-brand" onClick={e => { e.preventDefault(); navigate("inicio"); }}>
          <span className="astra-brand-tile"><span className="astra-logo-img" aria-hidden="true" /></span>
          <span className="astra-brand-wordmark">Astra</span>
        </a>
        <span className="astra-shell-spacer" />
        <NotificationBell navigate={navigate} />
      </header>}
      {searchHeader && <header className="astra-shell-header">
        {view === "descubrir" ? <CatalogSearchBar controller={catalog} />
          : <SearchBar value={cardQuery} onChange={value => setListQuery({ view, value })} placeholder={t("Buscar en tu lista…")} />}
      </header>}
      <main id="main-content" ref={mainRef} className={`astra-main${home ? " astra-home" : view === "calendario" ? " astra-calendar-main" : ""}`} tabIndex={-1}>
        <div className="astra-page-content" key={view} data-view={view}>
          {(home || view === "listas" || view.startsWith("lista/") || ["por-ver", "favoritas", "viendo"].includes(view)) && <PersonalCollection view={view} name={state.preferences.name} query={cardQuery}
            onQuery={value => setListQuery({ view, value })} navigate={navigate} />}
          {view === "descubrir" && <CatalogSearch controller={catalog} onRecommendations={() => navigate("recomendaciones")} />}
          {view === "recomendaciones" && <CatalogRecommendations onBack={() => navigate("descubrir")} />}
          {view === "calendario" && <PersonalCalendar navigate={navigate} />}
          {view === "perfil" && <AccountProfile name={state.preferences.name} username={state.preferences.username} onSettings={() => navigate("configuracion")} onOpenFavorites={() => navigate("favoritas")} onOpenTitle={() => navigate("inicio")} />}
          {view.startsWith("configuracion") && <Configuration screen={view === "configuracion" ? null : view.slice("configuracion/".length) as SettingsScreen} state={state}
            navigate={navigate} onSave={value => update({ type: "preferences", value }, "Configuración guardada")} onSignOut={onSignOut} />}
        </div>
      </main>
      <AstraTabBar active={navActive} name={state.preferences.name} onChange={navigate} bell={<NotificationBell navigate={navigate} />} />
      <DesktopSidePanel onOpenCalendar={() => navigate("calendario")} />
    </>}
    <PersonalNoticeToast />
    {notice && <div className="toast" role="status"><Check size={16} /><span>{notice}</span><button onClick={() => setNotice("")} aria-label={t("Cerrar aviso")}><X size={15} /></button></div>}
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
function AstraTabBar({ active, name, onChange, bell }: { active: string; name: string; onChange: (view: string) => void; bell: ReactNode }) {
  const { t } = useT();
  const { showTabLabels } = useDevicePreferences();
  return <nav className="astra-tab-bar" data-all-labels={showTabLabels} aria-label={t("Navegación principal")}>
    <span className="astra-nav-brand" aria-hidden="true"><span className="astra-logo-img" style={{ width: 46, height: 46 }} /></span>
    {NAV.map(({ id, label: source }) => { const label = t(source); return <Fragment key={id}>
      {/* En PC la campana vive en el riel, sobre el perfil; en móvil sigue en la cabecera de Inicio. */}
      {id === "perfil" && <span className="astra-nav-bell">{bell}</span>}
      <button type="button" className="astra-nav-button" title={label}
      aria-current={active === id ? "page" : undefined} onClick={() => onChange(id)}>
      <span className="astra-nav-icon">{id === "perfil"
        ? <span className="astra-nav-avatar"><OwnAvatar name={name} className="astra-avatar astra-own-avatar-nav" decorative /></span>
        : <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" strokeLinecap="round" aria-hidden="true">{NAV_ICONS[id]}</svg>}</span>
      <span className="sr-only">{label}</span><span className="astra-nav-label" aria-hidden="true">{label}</span>
    </button></Fragment>; })}
  </nav>;
}

function SessionPanel({ name, onBack, onSignOut }: { name: string; onBack: () => void; onSignOut: () => void }) {
  const { t } = useT();
  return <AuthShell>
    <section className={loginStyles.form} aria-labelledby="session-title">
      <h2 id="session-title" tabIndex={-1}>{t("Tu sesión")}</h2>
      <p className={loginStyles.formIntro}>{t("Has iniciado sesión como {name}.", { name })}</p>
      <button type="button" className={loginStyles.primary} onClick={onBack}>{t("Volver a mi colección")}</button>
      <button type="button" className={loginStyles.secondary} onClick={onSignOut}>{t("Cerrar sesión")}</button>
    </section>
  </AuthShell>;
}
