"use client";

import { useRef, useState, type ReactNode } from "react";
import { COLOR_THEME_PREVIEWS, updateDevicePreferences, type ColorTheme, type ColorVision, type TextScale } from "@/lib/device-preferences";
import { disablePush, enablePush, pushSupport, type NotificationPreferences, type ReminderCategory, type ReminderOffset } from "@/lib/notifications";
import { getSupabaseClient } from "@/lib/supabase-client";
import type { DemoState } from "@/lib/wireframe-state";
import { runThemeWipe, type ThemePoint } from "@/lib/theme-wipe";
import { LanguageToggle, useDevicePreferences, useT } from "./i18n";
import { InstallGuide } from "./install-guide";
import { ReminderChips, saveNotificationPreferences, useNotificationPreferences, usePushEnvironment, writeNotifications } from "./notification-preferences";
import { ProfileForm } from "./profile-editor";
import { BackButton } from "./ui";

// Opciones con la estructura del Astra original: grupos de filas que abren subpantallas
// (notificaciones, apariencia, idioma, accesibilidad, instalación) y el cierre de sesión al final.
export type SettingsScreen = "notificaciones" | "apariencia" | "idioma" | "accesibilidad" | "instalar";
export const SETTINGS_SCREENS: SettingsScreen[] = ["notificaciones", "apariencia", "idioma", "accesibilidad", "instalar"];
type Icon = "bell" | "palette" | "globe" | "eye" | "download" | "logout";

const THEMES: { value: ColorTheme; name: string; tag: string }[] = [
  { value: "arturo", name: "Arturo", tag: "Coral" }, { value: "sol", name: "Sol", tag: "Dorado" },
  { value: "antares", name: "Antares", tag: "Rojo" }, { value: "vega", name: "Vega", tag: "Azul" },
  { value: "sirio", name: "Sirio", tag: "Blanco" }, { value: "zuben", name: "Zubén", tag: "Verde" },
];
const TITLES: Record<SettingsScreen, string> = { notificaciones: "Notificaciones y recordatorios", apariencia: "Apariencia",
  idioma: "Idioma", accesibilidad: "Accesibilidad", instalar: "Instalar la app" };

function OptionIcon({ icon }: { icon: Icon }) {
  const paths: Record<Icon, ReactNode> = {
    bell: <><path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9" /><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0" /></>,
    palette: <><path d="M12 3a9 9 0 1 0 0 18c1.1 0 1.8-.9 1.5-1.9-.3-1 .4-2.1 1.5-2.1H17a4 4 0 0 0 4-4c0-5-4-10-9-10Z" /><circle cx="7.5" cy="11" r="1" /><circle cx="10.5" cy="7" r="1" /><circle cx="15.5" cy="8" r="1" /></>,
    globe: <><circle cx="12" cy="12" r="9" /><path d="M3 12h18M12 3c2.5 2.7 3.8 5.7 3.8 9s-1.3 6.3-3.8 9c-2.5-2.7-3.8-5.7-3.8-9S9.5 5.7 12 3Z" /></>,
    eye: <><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12Z" /><circle cx="12" cy="12" r="3" /></>,
    download: <><path d="M12 3v12" /><path d="m8 11 4 4 4-4" /><path d="M4 17v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2" /></>,
    logout: <><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" /><path d="M16 17l5-5-5-5" /><path d="M21 12H9" /></>,
  };
  return <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{paths[icon]}</svg>;
}

export function SettingsToggle({ label, hint, checked, onChange, disabled = false }: { label: string; hint: string; checked: boolean; disabled?: boolean; onChange: (checked: boolean, point: ThemePoint | null) => void }) {
  const point = useRef<ThemePoint | null>(null);
  return <label className="astra-settings-toggle" data-disabled={disabled || undefined} onPointerDown={event => { point.current = { x: event.clientX, y: event.clientY }; }}>
    <span><span className="astra-settings-toggle-label">{label}</span><span className="astra-settings-toggle-hint">{hint}</span></span>
    <span className="astra-settings-switch" data-checked={checked} aria-hidden="true"><span /></span>
    <input type="checkbox" role="switch" aria-label={label} checked={checked} disabled={disabled} onChange={event => { onChange(event.target.checked, point.current); point.current = null; }} />
  </label>;
}

const Divider = () => <div className="astra-option-divider" />;
function Card({ label, children }: { label?: string; children: ReactNode }) {
  return <section className="astra-option-card">{label && <div className="px-optlabel astra-option-label">{label}</div>}{children}</section>;
}
const BackPill = BackButton;

export { useNotificationPreferences };

export function Configuration({ screen, state, navigate, onSave, onSignOut }: {
  screen: SettingsScreen | null; state: DemoState; navigate: (view: string) => void;
  onSave: (value: Partial<DemoState["preferences"]>) => void; onSignOut: () => void;
}) {
  const { t, lang } = useT();
  const device = useDevicePreferences();
  const notifications = useNotificationPreferences();
  const theme = THEMES.find(item => item.value === device.colorTheme) ?? THEMES[0];
  if (!screen) {
    const groups: { icon: Icon; label: string; value?: string; screen: SettingsScreen }[][] = [
      [{ icon: "bell", label: t(TITLES.notificaciones), value: t(notifications.enabled ? "Activadas" : "Desactivadas"), screen: "notificaciones" }],
      [{ icon: "palette", label: t("Apariencia"), value: theme.name, screen: "apariencia" },
        { icon: "globe", label: t("Idioma"), value: lang === "es" ? "Español" : "English", screen: "idioma" },
        { icon: "eye", label: t("Accesibilidad"), screen: "accesibilidad" }],
      [{ icon: "download", label: t("Instalar la app"), screen: "instalar" }],
    ];
    return <div className="astra-options">
      <BackPill label={t("Volver al perfil")} onClick={() => navigate("perfil")} />
      <h1 className="astra-screen-title" tabIndex={-1}>{t("Opciones")}</h1>
      <Card label={t("Tu perfil")}><ProfileForm /></Card>
      <section aria-label={t("Opciones")} className="px-settings astra-settings-menu">
        {groups.map((group, index) => <div className="px-sgroup" key={index}>
          {group.map(row => <button type="button" className="px-srow astra-pressable" key={row.screen} onClick={() => navigate(`configuracion/${row.screen}`)}>
            <span className="px-sicon" data-icon={row.icon} aria-hidden="true"><OptionIcon icon={row.icon} /></span>
            <span className="px-slabel">{row.label}</span>
            {row.value && <span className="px-svalue">{row.value}</span>}
            <svg className="px-schev" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M9 6l6 6-6 6" /></svg>
          </button>)}
        </div>)}
        <button type="button" className="px-slogout astra-pressable" onClick={onSignOut}><OptionIcon icon="logout" />{t("Cerrar sesión")}</button>
      </section>
    </div>;
  }
  return <div className="astra-options">
    <BackPill label={t("Volver a opciones")} onClick={() => navigate("configuracion")} />
    <h1 className="astra-screen-title" tabIndex={-1} id={`settings-${screen}`}>{t(TITLES[screen])}</h1>
    {screen === "apariencia" && <Card label={t("Apariencia")}>
      <ThemePicker value={device.colorTheme} onChange={colorTheme => updateDevicePreferences({ colorTheme })} />
      <Divider />
      <SettingsToggle label={t("Modo oscuro")} hint={t("Cambia entre el tema claro y oscuro de Astra.")} checked={state.preferences.theme === "dark"}
        onChange={(checked, point) => runThemeWipe(checked, point, () => onSave({ theme: checked ? "dark" : "light" }))} />
    </Card>}
    {screen === "idioma" && <Card label={t("Idioma")}>
      <div className="astra-option-inline"><div className="astra-settings-toggle-label">{t("Idioma de Astra")}</div><LanguageToggle /></div>
      <p className="astra-option-note">{t("Cambia los textos de la app y los datos del catálogo. Algunas sinopsis de anime solo existen en inglés.")}</p>
    </Card>}
    {screen === "accesibilidad" && <>
      <Card label={t("Lectura y color")}>
        <TextScalePicker value={device.textScale} onChange={textScale => updateDevicePreferences({ textScale })} />
        <Divider />
        <SettingsToggle label={t("Mayor contraste")} hint={t("Refuerza el texto secundario y los bordes para leer con más claridad.")} checked={device.highContrast}
          onChange={highContrast => updateDevicePreferences({ highContrast })} />
        <Divider />
        <ColorVisionPicker value={device.colorVision} theme={device.colorTheme} onChange={colorVision => updateDevicePreferences({ colorVision })} />
      </Card>
      <Card label={t("Movimiento y transparencia")}>
        <SettingsToggle label={t("Reducir movimiento")} hint={t("Detiene las animaciones decorativas y acorta las transiciones de Astra.")} checked={state.preferences.reducedMotion}
          onChange={checked => onSave({ reducedMotion: checked })} />
        <Divider />
        <SettingsToggle label={t("Reducir transparencia")} hint={t("Reemplaza el efecto de vidrio por fondos sólidos para mejorar la legibilidad.")} checked={device.reduceTransparency}
          onChange={reduceTransparency => updateDevicePreferences({ reduceTransparency })} />
      </Card>
      <Card label={t("Interfaz")}>
        <SettingsToggle label={t("Mostrar todos los nombres de pestaña")} hint={t("Muestra el nombre de cada pestaña. En el modo compacto, la barra muestra el nombre de la pestaña activa.")}
          checked={device.showTabLabels} onChange={showTabLabels => updateDevicePreferences({ showTabLabels })} />
      </Card>
    </>}
    {screen === "notificaciones" && <NotificationSettings />}
    {screen === "instalar" && <section className="astra-option-card" aria-labelledby="install-heading">
      <div className="px-optlabel astra-option-label" id="install-heading">{t("Instalar la app")}</div>
      <InstallGuide />
    </section>}
  </div>;
}

function ThemePicker({ value, onChange }: { value: ColorTheme; onChange: (value: ColorTheme) => void }) {
  const { t } = useT();
  return <div>
    <div className="astra-settings-toggle-label">{t("Tema de color")}</div>
    <div className="astra-settings-toggle-hint">{t("Elige la paleta de tu universo. Cada estrella incluye una versión clara y oscura.")}</div>
    <div role="group" aria-label={t("Tema de color")} className="astra-theme-picker">
      {THEMES.map(option => <button key={option.value} type="button" aria-pressed={value === option.value}
        className="astra-pressable" onClick={() => onChange(option.value)}>
        <span className="astra-theme-orb" aria-hidden="true" style={{ background: COLOR_THEME_PREVIEWS[option.value].glow }} />
        <strong>{option.name}</strong><small>{t(option.tag)}</small>
      </button>)}
    </div>
  </div>;
}

function TextScalePicker({ value, onChange }: { value: TextScale; onChange: (value: TextScale) => void }) {
  const { t } = useT();
  const options: [TextScale, string, number][] = [["sm", "Pequeño", 12], ["md", "Normal", 16], ["lg", "Grande", 21], ["xl", "Muy grande", 26]];
  return <div>
    <div className="astra-settings-toggle-label">{t("Tamaño de texto")}</div>
    <div className="astra-settings-toggle-hint">{t("Agranda el texto y el contenido para leer con más comodidad.")}</div>
    <div role="group" aria-label={t("Tamaño de texto")} className="astra-text-scale">
      {options.map(([option, label, size]) => <button key={option} type="button" aria-label={t(label)} aria-pressed={value === option}
        className="astra-pressable" style={{ fontSize: size }} onClick={() => onChange(option)}>A</button>)}
    </div>
  </div>;
}

function ColorVisionPicker({ value, theme, onChange }: { value: ColorVision; theme: ColorTheme; onChange: (value: ColorVision) => void }) {
  const { t } = useT();
  const options: { value: ColorVision; name: string; tag: string; colors: readonly string[] }[] = [
    { value: "standard", name: "Estándar", tag: "Colores del tema", colors: COLOR_THEME_PREVIEWS[theme].colors },
    { value: "red-green", name: "Rojo–verde", tag: "Deuteranopía · Protanopía", colors: ["#0072b2", "#e69f00", "#56b4e9"] },
    { value: "blue-yellow", name: "Azul–amarillo", tag: "Tritanopía", colors: ["#c2185b", "#d55e00", "#009e73"] },
  ];
  return <div>
    <div className="astra-settings-toggle-label">{t("Colores para daltonismo")}</div>
    <div className="astra-settings-toggle-hint">{t("Usa acentos que no dependen de distinguir los tonos afectados.")}</div>
    <div role="group" aria-label={t("Colores para daltonismo")} className="astra-vision-picker">
      {options.map(option => <button key={option.value} type="button" aria-pressed={value === option.value} className="astra-pressable" onClick={() => onChange(option.value)}>
        <span aria-hidden="true">{option.colors.map(color => <i key={color} style={{ background: color }} />)}</span>
        <strong>{t(option.name)}</strong><small>{t(option.tag)}</small>
      </button>)}
    </div>
  </div>;
}

function NotificationSettings() {
  const { t, lang } = useT();
  const prefs = useNotificationPreferences();
  const env = usePushEnvironment();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const support = env === undefined ? null : pushSupport(env);
  const enabled = prefs.enabled && support === "supported" && env?.permission() === "granted";
  const client = getSupabaseClient();
  async function toggle(next: boolean) {
    if (busy || !client || !env) return;
    setBusy(true); setMessage("");
    try {
      if (next) {
        const result = await enablePush(client, env, { ...prefs, enabled: true }, lang);
        if (result.ok) { writeNotifications({ ...prefs, enabled: true }); setMessage("Las notificaciones están activas en este dispositivo."); }
        else setMessage(result.error);
      } else {
        await disablePush(client, env).catch(() => undefined);
        writeNotifications({ ...prefs, enabled: false });
      }
    } finally { setBusy(false); }
  }
  async function change(update: Partial<NotificationPreferences>) {
    const result = await saveNotificationPreferences({ ...prefs, ...update }, lang);
    setMessage(result.ok ? "" : result.error);
  }
  const timing = (category: ReminderCategory, offsets: ReminderOffset[]) => void change({ timing: { ...prefs.timing, [category]: offsets } });
  async function test() {
    const registration = await env?.registration();
    if (!registration) { setMessage("Las notificaciones necesitan la versión instalable de Astra (HTTPS)."); return; }
    await registration.showNotification("Astra", { body: t("Así se verán tus avisos de estrenos y episodios."), icon: "/icons/icon-192.png", tag: "astra-test", data: { url: "/#calendario" } });
  }
  const hint = support === null ? "Comprobando este dispositivo…"
    : support === "unsupported" ? "Este navegador no admite notificaciones push. En iPhone, instala Astra en la pantalla de inicio primero."
      : support === "unconfigured" ? "Las notificaciones push aún no están configuradas en este despliegue."
        : support === "denied" ? "Bloqueaste las notificaciones. Puedes permitirlas en los ajustes del navegador."
          : enabled ? "Las notificaciones están activas en este dispositivo." : "Permite que Astra envíe avisos de estrenos y próximos episodios del calendario.";
  const titleCount = Object.keys(prefs.byTitle).length;
  return <>
    <section className="astra-notify-card">
      <div className="astra-notify-head">
        <span className="astra-notify-icon" aria-hidden="true"><OptionIcon icon="bell" /></span>
        <div>
          <div className="astra-notify-title">{t("Permiso del navegador")}</div>
          <p>{t(hint)}</p>
          {message && message !== hint && <p role="status">{t(message)}</p>}
        </div>
      </div>
      <div className="astra-notify-actions">
        <button type="button" className="astra-sheet-primary astra-pressable" disabled={busy || (!enabled && support !== "supported")} aria-busy={busy}
          onClick={() => void toggle(!enabled)}>{t(enabled ? "Desactivar" : "Permitir notificaciones")}</button>
        {enabled && <button type="button" className="astra-sheet-secondary astra-pressable" onClick={() => void test()}>{t("Enviar prueba")}</button>}
      </div>
    </section>
    <Card label={t("Recordatorios del calendario")}>
      <p className="astra-option-note astra-option-note-top">{t("Elige cuándo avisarte. Puedes combinar varios avisos; las fechas sin hora se avisan a las 9:00.")}</p>
      <SettingsToggle label={t("Estrenos")} hint={t("Películas, series y temporadas que empiezan.")} checked={prefs.premieres} onChange={premieres => void change({ premieres })} />
      <ReminderTiming category="premieres" value={prefs.timing.premieres} disabled={!prefs.premieres} onChange={timing} />
      <Divider />
      <SettingsToggle label={t("Nuevos episodios")} hint={t("Series y anime que sigues en tu calendario.")} checked={prefs.episodes} onChange={episodes => void change({ episodes })} />
      <ReminderTiming category="episodes" value={prefs.timing.episodes} disabled={!prefs.episodes} onChange={timing} />
      {titleCount > 0 && <div className="astra-reminder-titles">
        <span>{t(titleCount === 1 ? "{count} título con aviso propio" : "{count} títulos con aviso propio", { count: titleCount })}</span>
        <button type="button" className="astra-text-button" onClick={() => void change({ byTitle: {} })}>{t("Usar el ajuste general")}</button>
      </div>}
    </Card>
    <Card label={t("Qué más te avisamos")}>
      <SettingsToggle label={t("Listas compartidas")} hint={t("Cuando te invitan a una lista.")} checked={prefs.lists} onChange={lists => void change({ lists })} />
      <Divider />
      <SettingsToggle label={t("Solicitudes de amistad")} hint={t("Cuando alguien quiere ser tu amigo en Astra.")} checked={prefs.friends} onChange={friends => void change({ friends })} />
      <p className="astra-option-note">{t("El centro de avisos de Inicio muestra lo de hoy y mañana aunque no actives las notificaciones push.")}</p>
    </Card>
  </>;
}

function ReminderTiming({ category, value, disabled, onChange }: { category: ReminderCategory; value: ReminderOffset[]; disabled: boolean; onChange(category: ReminderCategory, value: ReminderOffset[]): void }) {
  const { t } = useT();
  return <div className="astra-reminder-timing" data-disabled={disabled || undefined}>
    <button type="button" className="astra-filter-chip astra-pressable astra-reminder-none" aria-pressed={value.length === 0} disabled={disabled}
      onClick={() => onChange(category, [])}>{t("Sin aviso")}</button>
    <ReminderChips value={value} disabled={disabled} onChange={next => onChange(category, next)} />
  </div>;
}
