"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { browserPushEnvironment, NOTIFICATION_PREFERENCES_KEY, normalizeOffsets, parseNotificationPreferences, REMINDER_OFFSETS, syncPush, titleReminder,
  type NotificationPreferences, type PushEnvironment, type ReminderCategory, type ReminderOffset } from "@/lib/notifications";
import { getSupabaseClient } from "@/lib/supabase-client";
import { useT } from "./i18n";
import { Modal } from "./ui";

// AST-060: preferencias de avisos del dispositivo como estado externo compartido por Ajustes y
// el Calendario. Cada cambio se guarda en localStorage y, si el push está activo, en la cuenta.
const listeners = new Set<() => void>();
let cache: { raw: string | null; value: NotificationPreferences } | null = null;
function read(): NotificationPreferences {
  let raw: string | null = null;
  try { raw = window.localStorage.getItem(NOTIFICATION_PREFERENCES_KEY); } catch { raw = null; }
  if (!cache || cache.raw !== raw) cache = { raw, value: parseNotificationPreferences(raw) };
  return cache.value;
}
const SERVER_VALUE = parseNotificationPreferences(null);
export function writeNotifications(value: NotificationPreferences) {
  try { window.localStorage.setItem(NOTIFICATION_PREFERENCES_KEY, JSON.stringify(value)); }
  catch { cache = { raw: JSON.stringify(value), value }; /* Sin almacenamiento: dura la sesión. */ }
  listeners.forEach(listener => listener());
}
export function useNotificationPreferences() {
  return useSyncExternalStore(listener => { listeners.add(listener); return () => listeners.delete(listener); }, read, () => SERVER_VALUE);
}

// El entorno push se resuelve una vez: la clave pública puede venir de la función de envío.
let environment: Promise<PushEnvironment | null> | null = null;
export function loadPushEnvironment() {
  environment ??= browserPushEnvironment(async () => {
    const client = getSupabaseClient();
    if (!client) return "";
    const { data, error } = await client.functions.invoke<{ publicKey?: string }>("notifications", { method: "GET" });
    return error ? "" : data?.publicKey ?? "";
  }).then(env => { if (!env?.vapidKey) environment = null; return env; });
  return environment;
}
/** undefined mientras se resuelve. */
export function usePushEnvironment() {
  const [env, setEnv] = useState<PushEnvironment | null | undefined>(undefined);
  useEffect(() => { let alive = true; void loadPushEnvironment().then(value => { if (alive) setEnv(value); }); return () => { alive = false; }; }, []);
  return env;
}

/** Guarda en el dispositivo y, si el push está activo, en la cuenta. */
export async function saveNotificationPreferences(next: NotificationPreferences, language: "es" | "en") {
  writeNotifications(next);
  const client = getSupabaseClient();
  if (!client || !next.enabled) return { ok: true } as const;
  return syncPush(client, await loadPushEnvironment(), next, language)
    .catch(() => ({ ok: false as const, error: "No pudimos guardar tus preferencias de notificaciones. Inténtalo de nuevo." }));
}

/** Al abrir Astra, reenvía idioma, zona y horarios (y renueva la suscripción si cambió la clave). */
let refreshed = false;
export function usePushRefresh(signedIn: boolean) {
  const { lang } = useT();
  useEffect(() => {
    if (!signedIn || refreshed || !read().enabled) return;
    refreshed = true;
    void saveNotificationPreferences(read(), lang);
  }, [signedIn, lang]);
}

export function reminderLabel(offset: ReminderOffset, t: (source: string, vars?: Record<string, string | number>) => string) {
  const before = -offset;
  if (before === 0) return t("Al estrenarse");
  if (before < 60) return t("{count} min antes", { count: before });
  if (before < 1440) return t(before === 60 ? "1 hora antes" : "{count} horas antes", { count: before / 60 });
  if (before < 10080) return t(before === 1440 ? "1 día antes" : "{count} días antes", { count: before / 1440 });
  return t("1 semana antes");
}
export function reminderSummary(offsets: ReminderOffset[], t: Parameters<typeof reminderLabel>[1]) {
  return offsets.length ? offsets.map(offset => reminderLabel(offset, t)).join(" · ") : t("Sin aviso");
}

/** Varios avisos combinables, como en Astra original. */
export function ReminderChips({ value, onChange, disabled = false, options = REMINDER_OFFSETS }: {
  value: ReminderOffset[]; onChange(next: ReminderOffset[]): void; disabled?: boolean; options?: readonly ReminderOffset[];
}) {
  const { t } = useT();
  const toggle = (offset: ReminderOffset) => onChange(normalizeOffsets(value.includes(offset) ? value.filter(item => item !== offset) : [...value, offset]) ?? []);
  return <div className="astra-reminder-chips" role="group" aria-disabled={disabled || undefined}>
    {options.map(offset => <button key={offset} type="button" className="astra-filter-chip astra-pressable" aria-pressed={value.includes(offset)} disabled={disabled}
      onClick={() => toggle(offset)}>{reminderLabel(offset, t)}</button>)}
  </div>;
}

const TITLE_OPTIONS: readonly ReminderOffset[] = [0, -5, -10, -15, -30, -60, -120, -1440];

/** Aviso de un título del calendario: sigue el general, es a medida o está apagado. */
export function TitleReminderSheet({ titleId, name, category, onClose }: { titleId: string; name: string; category: ReminderCategory; onClose(): void }) {
  const { t, lang } = useT();
  const prefs = useNotificationPreferences();
  const current = titleReminder(prefs, titleId, category);
  const [mode, setMode] = useState(current.state);
  const [offsets, setOffsets] = useState<ReminderOffset[]>(current.state === "custom" ? current.offsets : [-60]);
  const [error, setError] = useState("");
  const apply = async () => {
    const byTitle = { ...prefs.byTitle };
    if (mode === "default") delete byTitle[titleId];
    else byTitle[titleId] = mode === "off" ? [] : offsets;
    const result = await saveNotificationPreferences({ ...prefs, byTitle }, lang);
    if (result.ok) onClose(); else setError(result.error);
  };
  return <Modal title={name} onClose={onClose}>
    <p className="astra-sheet-sub">{t("Elige cuándo avisarte de los episodios de este título. Reemplaza el ajuste general.")}</p>
    {!prefs.enabled && <p className="astra-sheet-sub">{t("Activa las notificaciones en Ajustes para recibir estos avisos.")}</p>}
    <div className="astra-sheet-label">{t("Aviso")}</div>
    <div className="astra-reminder-modes" role="radiogroup" aria-label={t("Aviso")}>
      {(["default", "custom", "off"] as const).map(value => <button key={value} type="button" role="radio" aria-checked={mode === value}
        className="astra-pressable" onClick={() => setMode(value)}>{t(value === "default" ? "Por defecto" : value === "custom" ? "Personalizado" : "Apagado")}</button>)}
    </div>
    {mode === "default" && <p className="astra-reminder-general">{reminderSummary(prefs.timing[category], t)}</p>}
    {mode === "custom" && <div className="astra-reminder-custom">
      <ReminderChips value={offsets} onChange={setOffsets} options={TITLE_OPTIONS} />
      <p className="astra-option-note">{t("Puedes elegir varios avisos.")}</p>
    </div>}
    {error && <p role="alert" className="astra-sheet-error">{t(error)}</p>}
    <div className="astra-sheet-actions">
      <button type="button" className="astra-sheet-secondary astra-pressable" onClick={onClose}>{t("Cancelar")}</button>
      <button type="button" className="astra-sheet-primary astra-pressable" onClick={() => void apply()}>{t("Listo")}</button>
    </div>
  </Modal>;
}
