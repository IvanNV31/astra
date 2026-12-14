// Preferencias del dispositivo: idioma, tema de color y accesibilidad.
// Viven en localStorage (no son datos privados de la cuenta) y se aplican en <html>
// para alcanzar también la pantalla de acceso y los diálogos.
export type Lang = "es" | "en";
export type ColorTheme = "arturo" | "sol" | "antares" | "vega" | "sirio" | "zuben";
export type TextScale = "sm" | "md" | "lg" | "xl";
export type ColorVision = "standard" | "red-green" | "blue-yellow";
export interface DevicePreferences {
  language: Lang;
  colorTheme: ColorTheme;
  textScale: TextScale;
  highContrast: boolean;
  colorVision: ColorVision;
  reduceTransparency: boolean;
  showTabLabels: boolean;
}
export const DEVICE_PREFERENCES_KEY = "astra-device-preferences-v1";
export const COLOR_THEMES: ColorTheme[] = ["arturo", "sol", "antares", "vega", "sirio", "zuben"];
export const DEFAULT_DEVICE_PREFERENCES: DevicePreferences = {
  language: "es", colorTheme: "arturo", textScale: "md", highContrast: false, colorVision: "standard", reduceTransparency: false, showTabLabels: false,
};
export const COLOR_THEME_PREVIEWS: Record<ColorTheme, { glow: string; colors: [string, string, string] }> = {
  arturo: { glow: "radial-gradient(circle at 38% 34%, #ffd9a0, #ff6f3c 58%, #e5322b)", colors: ["#e5322b", "#ffb100", "#19c37d"] },
  sol: { glow: "radial-gradient(circle at 38% 34%, #fff0b8, #f5b301 56%, #e29500)", colors: ["#e29500", "#f5b301", "#f08c1e"] },
  antares: { glow: "radial-gradient(circle at 38% 34%, #ffc9b8, #ff5a4e 54%, #d62839)", colors: ["#d62839", "#e23a2e", "#f0563c"] },
  vega: { glow: "radial-gradient(circle at 38% 34%, #dcebff, #5b8def 54%, #2563eb)", colors: ["#2563eb", "#3b82f6", "#5b8def"] },
  sirio: { glow: "radial-gradient(circle at 38% 34%, #ffffff, #dce7fa 52%, #9db8d8)", colors: ["#2b3a67", "#5e7bb0", "#9db8d8"] },
  zuben: { glow: "radial-gradient(circle at 38% 34%, #cff6e2, #34d399 54%, #0e9f6e)", colors: ["#0e9f6e", "#12b886", "#34d399"] },
};

const pick = <T extends string>(value: unknown, options: readonly T[], fallback: T): T => options.includes(value as T) ? value as T : fallback;
export function parseDevicePreferences(raw: string | null): DevicePreferences {
  if (!raw) return { ...DEFAULT_DEVICE_PREFERENCES };
  try {
    const value = JSON.parse(raw) as Record<string, unknown>;
    if (!value || typeof value !== "object" || Array.isArray(value)) return { ...DEFAULT_DEVICE_PREFERENCES };
    return {
      language: pick(value.language, ["es", "en"] as const, "es"),
      colorTheme: pick(value.colorTheme, COLOR_THEMES, "arturo"),
      textScale: pick(value.textScale, ["sm", "md", "lg", "xl"] as const, "md"),
      highContrast: value.highContrast === true,
      colorVision: pick(value.colorVision, ["standard", "red-green", "blue-yellow"] as const, "standard"),
      reduceTransparency: value.reduceTransparency === true,
      showTabLabels: value.showTabLabels === true,
    };
  } catch { return { ...DEFAULT_DEVICE_PREFERENCES }; }
}

/** Atributos de <html>; también los usa el script previo a la hidratación. */
export function applyDevicePreferences(prefs: DevicePreferences, root: HTMLElement = document.documentElement) {
  root.lang = prefs.language;
  root.dataset.astraTheme = prefs.colorTheme;
  root.dataset.astraTextScale = prefs.textScale;
  root.dataset.astraHighContrast = String(prefs.highContrast);
  root.dataset.astraColorVision = prefs.colorVision;
  root.dataset.astraReduceTransparency = String(prefs.reduceTransparency);
}

let snapshot: DevicePreferences = DEFAULT_DEVICE_PREFERENCES;
let loaded = false;
const listeners = new Set<() => void>();
function load() {
  if (loaded || typeof window === "undefined") return;
  loaded = true;
  try { snapshot = parseDevicePreferences(window.localStorage.getItem(DEVICE_PREFERENCES_KEY)); } catch { snapshot = { ...DEFAULT_DEVICE_PREFERENCES }; }
}
export function getDevicePreferences() { load(); return snapshot; }
export const getServerDevicePreferences = () => DEFAULT_DEVICE_PREFERENCES;
export const catalogLanguageNow = () => getDevicePreferences().language === "en" ? "en-US" as const : "es-ES" as const;
export function subscribeDevicePreferences(listener: () => void) {
  listeners.add(listener);
  const onStorage = (event: StorageEvent) => {
    if (event.key !== DEVICE_PREFERENCES_KEY) return;
    snapshot = parseDevicePreferences(event.newValue); applyDevicePreferences(snapshot); listeners.forEach(notify => notify());
  };
  window.addEventListener("storage", onStorage);
  return () => { listeners.delete(listener); window.removeEventListener("storage", onStorage); };
}
export function updateDevicePreferences(change: Partial<DevicePreferences>) {
  load();
  snapshot = { ...snapshot, ...change };
  try { window.localStorage.setItem(DEVICE_PREFERENCES_KEY, JSON.stringify(snapshot)); } catch { /* Se aplica solo en esta sesión. */ }
  applyDevicePreferences(snapshot);
  listeners.forEach(notify => notify());
}

/** Script en línea que aplica las preferencias antes de pintar para evitar destellos. */
export const DEVICE_PREFERENCES_BOOT = `try{var p=JSON.parse(localStorage.getItem(${JSON.stringify(DEVICE_PREFERENCES_KEY)})||"{}"),r=document.documentElement;`
  + `r.lang=p.language==="en"?"en":"es";if(p.colorTheme)r.dataset.astraTheme=String(p.colorTheme);if(p.textScale)r.dataset.astraTextScale=String(p.textScale);`
  + `r.dataset.astraHighContrast=String(p.highContrast===true);if(p.colorVision)r.dataset.astraColorVision=String(p.colorVision);`
  + `r.dataset.astraReduceTransparency=String(p.reduceTransparency===true)}catch(e){}`;
