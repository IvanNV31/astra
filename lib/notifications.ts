// AST-058/AST-060: preferencias y suscripción Web Push, como en Astra original. Las preferencias
// del dispositivo se guardan en localStorage; la suscripción y los horarios elegidos, en Supabase
// (save_push_subscription), para que el envío programado funcione con la app cerrada.
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "./database.types.ts";

/** Minutos respecto al estreno (negativos = antes). Mismas opciones que el servidor. */
export const REMINDER_OFFSETS = [0, -5, -10, -15, -30, -60, -120, -1440, -2880, -10080] as const;
export type ReminderOffset = (typeof REMINDER_OFFSETS)[number];
export type ReminderCategory = "premieres" | "episodes";

export interface NotificationPreferences {
  enabled: boolean; premieres: boolean; episodes: boolean; lists: boolean; friends: boolean;
  /** Cuándo avisar de cada tipo de evento; una lista vacía no avisa. */
  timing: Record<ReminderCategory, ReminderOffset[]>;
  /** Excepciones por título (id de Astra). Una lista vacía apaga los avisos de ese título. */
  byTitle: Record<string, ReminderOffset[]>;
}
export type NotificationSupport = "supported" | "unsupported" | "denied" | "unconfigured";
export const NOTIFICATION_PREFERENCES_KEY = "astra-notifications-v1";
export const DEFAULT_NOTIFICATION_PREFERENCES: NotificationPreferences = { enabled: false, premieres: true, episodes: true, lists: true, friends: true,
  timing: { premieres: [-60], episodes: [-60] }, byTitle: {} };

const isOffset = (value: unknown): value is ReminderOffset => (REMINDER_OFFSETS as readonly unknown[]).includes(value);
/** Ordena de más lejano a más cercano y sin repetidos. */
export const normalizeOffsets = (values: unknown): ReminderOffset[] | null => Array.isArray(values) ? [...new Set(values.filter(isOffset))].sort((a, b) => a - b) : null;
const TITLE_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

export function parseNotificationPreferences(raw: string | null): NotificationPreferences {
  const defaults = DEFAULT_NOTIFICATION_PREFERENCES;
  try {
    const value = raw ? JSON.parse(raw) as Record<string, unknown> : null;
    if (!value || typeof value !== "object" || Array.isArray(value)) return structuredClone(defaults);
    const flag = (key: "enabled" | "premieres" | "episodes" | "lists" | "friends") => typeof value[key] === "boolean" ? value[key] as boolean : defaults[key];
    const timing = (value.timing && typeof value.timing === "object" ? value.timing : {}) as Record<string, unknown>;
    const byTitle = value.byTitle && typeof value.byTitle === "object" && !Array.isArray(value.byTitle)
      ? Object.fromEntries(Object.entries(value.byTitle as Record<string, unknown>).flatMap(([id, offsets]) => {
        const valid = TITLE_ID.test(id) ? normalizeOffsets(offsets) : null;
        return valid ? [[id, valid]] : [];
      }).slice(0, 300)) : {};
    return { enabled: flag("enabled"), premieres: flag("premieres"), episodes: flag("episodes"), lists: flag("lists"), friends: flag("friends"),
      timing: { premieres: normalizeOffsets(timing.premieres) ?? [...defaults.timing.premieres], episodes: normalizeOffsets(timing.episodes) ?? [...defaults.timing.episodes] },
      byTitle };
  } catch { return structuredClone(defaults); }
}

/** Avisos que recibe un título: su excepción o el ajuste general de su tipo de evento. */
export function titleReminder(prefs: NotificationPreferences, titleId: string, category: ReminderCategory): { state: "default" | "custom" | "off"; offsets: ReminderOffset[] } {
  const custom = prefs.byTitle[titleId];
  if (!custom) return { state: "default", offsets: prefs.timing[category] };
  return { state: custom.length ? "custom" : "off", offsets: custom };
}

/** Clave pública VAPID (base64url) → bytes para pushManager.subscribe. */
export function vapidKeyBytes(key: string): Uint8Array<ArrayBuffer> {
  const base64 = (key + "=".repeat((4 - key.length % 4) % 4)).replace(/-/g, "+").replace(/_/g, "/");
  const binary = atob(base64);
  const bytes = new Uint8Array(new ArrayBuffer(binary.length));
  for (let index = 0; index < binary.length; index++) bytes[index] = binary.charCodeAt(index);
  return bytes;
}

export interface PushEnvironment {
  vapidKey: string;
  permission(): NotificationPermission | "unsupported";
  requestPermission(): Promise<NotificationPermission>;
  registration(): Promise<{ pushManager: { getSubscription(): Promise<PushSubscriptionLike | null>; subscribe(options: { userVisibleOnly: true; applicationServerKey: Uint8Array<ArrayBuffer> }): Promise<PushSubscriptionLike> };
    showNotification(title: string, options: { body: string; icon: string; tag: string; data: { url: string } }): Promise<void> } | null>;
  timeZone(): string;
}
export interface PushSubscriptionLike {
  endpoint: string; options?: { applicationServerKey?: ArrayBuffer | null };
  toJSON(): { keys?: { p256dh?: string; auth?: string } }; unsubscribe(): Promise<boolean>;
}

export function pushSupport(env: PushEnvironment | null): NotificationSupport {
  if (!env || env.permission() === "unsupported") return "unsupported";
  if (!env.vapidKey) return "unconfigured";
  return env.permission() === "denied" ? "denied" : "supported";
}

type Client = Pick<SupabaseClient<Database>, "rpc" | "from">;
type Result = { ok: true } | { ok: false; error: string };
const FAILED = "No pudimos activar las notificaciones. Inténtalo de nuevo.";

/** Pide permiso (desde el gesto del usuario), suscribe el navegador y guarda la suscripción. */
export async function enablePush(client: Client, env: PushEnvironment, prefs: NotificationPreferences, language: "es" | "en"): Promise<Result> {
  if (pushSupport(env) === "unsupported") return { ok: false, error: "Este navegador no admite notificaciones push. En iPhone, instala Astra en la pantalla de inicio primero." };
  if (pushSupport(env) === "unconfigured") return { ok: false, error: "Las notificaciones push aún no están configuradas en este despliegue." };
  // Pedir permiso antes de cualquier espera: Safari descarta la petición si no viene del toque.
  const permission = await env.requestPermission();
  if (permission !== "granted") return { ok: false, error: "No diste permiso para mostrar notificaciones. Puedes activarlo en los ajustes del navegador." };
  return subscribe(client, env, prefs, language);
}

/** Con permiso ya concedido: crea o reutiliza la suscripción y guarda preferencias y horarios. */
export async function subscribePush(client: Client, env: PushEnvironment, prefs: NotificationPreferences, language: "es" | "en"): Promise<Result> {
  if (pushSupport(env) !== "supported" || env.permission() !== "granted") return { ok: false, error: FAILED };
  return subscribe(client, env, prefs, language);
}

async function subscribe(client: Client, env: PushEnvironment, prefs: NotificationPreferences, language: "es" | "en"): Promise<Result> {
  const registration = await env.registration();
  if (!registration) return { ok: false, error: "Las notificaciones necesitan la versión instalable de Astra (HTTPS)." };
  try {
    const key = vapidKeyBytes(env.vapidKey);
    let subscription = await registration.pushManager.getSubscription();
    // Una suscripción queda atada a la clave con que se creó: si el servidor cambió de clave,
    // reutilizarla haría fallar cada envío. Se descarta y se crea una compatible.
    if (subscription && !sameKey(subscription.options?.applicationServerKey, key)) {
      await client.from("push_subscriptions").delete().eq("endpoint", subscription.endpoint);
      await subscription.unsubscribe().catch(() => false);
      subscription = null;
    }
    subscription ??= await registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key });
    return await savePush(client, subscription, env.timeZone(), prefs, language);
  } catch { return { ok: false, error: FAILED }; }
}

function sameKey(actual: ArrayBuffer | null | undefined, expected: Uint8Array) {
  // Sin información de clave (navegadores antiguos) se asume compatible.
  if (!actual) return true;
  const bytes = new Uint8Array(actual);
  return bytes.length === expected.length && bytes.every((value, index) => value === expected[index]);
}

export async function savePush(client: Client, subscription: PushSubscriptionLike, timeZone: string, prefs: NotificationPreferences, language: "es" | "en"): Promise<Result> {
  const keys = subscription.toJSON().keys ?? {};
  if (!keys.p256dh || !keys.auth) return { ok: false, error: FAILED };
  const { error } = await client.rpc("save_push_subscription", { p_endpoint: subscription.endpoint, p_p256dh: keys.p256dh, p_auth: keys.auth,
    p_language: language, p_time_zone: timeZone, p_premieres: prefs.premieres, p_episodes: prefs.episodes, p_lists: prefs.lists,
    p_friends: prefs.friends, p_timing: prefs.timing, p_title_timing: prefs.byTitle });
  return error ? { ok: false, error: "No pudimos guardar tus preferencias de notificaciones. Inténtalo de nuevo." } : { ok: true };
}

/** Quita la suscripción del navegador y de la cuenta. */
export async function disablePush(client: Client, env: PushEnvironment | null): Promise<void> {
  const subscription = await (await env?.registration())?.pushManager.getSubscription();
  if (!subscription) return;
  await client.from("push_subscriptions").delete().eq("endpoint", subscription.endpoint);
  await subscription.unsubscribe().catch(() => false);
}

/** Reenvía categorías, horarios, idioma y zona sin volver a pedir permiso. */
export async function syncPush(client: Client, env: PushEnvironment | null, prefs: NotificationPreferences, language: "es" | "en"): Promise<Result> {
  if (!env || !prefs.enabled || env.permission() !== "granted") return { ok: true };
  return subscribePush(client, env, prefs, language);
}

/** Clave pública del despliegue o, si no se compiló con ella, la que publica la función de envío. */
let keyRequest: Promise<string> | null = null;
export function resolveVapidKey(buildKey: string, fetchKey: () => Promise<string>): Promise<string> {
  if (buildKey) return Promise.resolve(buildKey);
  keyRequest ??= fetchKey().then(key => /^[A-Za-z0-9_-]{80,100}$/.test(key) ? key : "").catch(() => "")
    .then(key => { if (!key) keyRequest = null; return key; });
  return keyRequest;
}

export async function browserPushEnvironment(fetchKey: () => Promise<string>): Promise<PushEnvironment | null> {
  if (typeof window === "undefined") return null;
  const supported = window.isSecureContext && "Notification" in window && "serviceWorker" in navigator && "PushManager" in window;
  return {
    vapidKey: supported ? await resolveVapidKey(process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY ?? "", fetchKey) : "",
    permission: () => supported ? Notification.permission : "unsupported",
    requestPermission: () => Notification.requestPermission(),
    registration: async () => {
      if (!supported) return null;
      // En desarrollo no se registra sw.js: sin registro no hay push. Si el worker aún se está
      // instalando (primera visita), se espera a que quede activo.
      const registration = await navigator.serviceWorker.getRegistration();
      if (!registration) return null;
      const ready = registration.active ? registration
        : await Promise.race([navigator.serviceWorker.ready, new Promise<null>(resolve => setTimeout(() => resolve(null), 5000))]);
      return ready?.active ? ready as never : null;
    },
    timeZone: () => Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC",
  };
}
