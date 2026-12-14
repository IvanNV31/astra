// AST-058: preferencias y suscripción Web Push. Las preferencias del dispositivo se guardan en
// localStorage; la suscripción, en Supabase (save_push_subscription) para el envío programado.
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "./database.types.ts";

export interface NotificationPreferences { enabled: boolean; premieres: boolean; episodes: boolean; lists: boolean }
export type NotificationSupport = "supported" | "unsupported" | "denied" | "unconfigured";
export const NOTIFICATION_PREFERENCES_KEY = "astra-notifications-v1";
export const DEFAULT_NOTIFICATION_PREFERENCES: NotificationPreferences = { enabled: false, premieres: true, episodes: true, lists: true };

export function parseNotificationPreferences(raw: string | null): NotificationPreferences {
  try {
    const value = raw ? JSON.parse(raw) as Record<string, unknown> : null;
    if (!value || typeof value !== "object" || Array.isArray(value)) return { ...DEFAULT_NOTIFICATION_PREFERENCES };
    const flag = (key: keyof NotificationPreferences) => typeof value[key] === "boolean" ? value[key] as boolean : DEFAULT_NOTIFICATION_PREFERENCES[key];
    return { enabled: flag("enabled"), premieres: flag("premieres"), episodes: flag("episodes"), lists: flag("lists") };
  } catch { return { ...DEFAULT_NOTIFICATION_PREFERENCES }; }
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
export interface PushSubscriptionLike { endpoint: string; toJSON(): { keys?: { p256dh?: string; auth?: string } }; unsubscribe(): Promise<boolean> }

export function pushSupport(env: PushEnvironment | null): NotificationSupport {
  if (!env || env.permission() === "unsupported") return "unsupported";
  if (!env.vapidKey) return "unconfigured";
  return env.permission() === "denied" ? "denied" : "supported";
}

type Client = Pick<SupabaseClient<Database>, "rpc" | "from">;
/** Pide permiso, suscribe el navegador y guarda la suscripción con las categorías activas. */
export async function enablePush(client: Client, env: PushEnvironment, prefs: NotificationPreferences, language: "es" | "en"): Promise<{ ok: true } | { ok: false; error: string }> {
  if (pushSupport(env) === "unsupported") return { ok: false, error: "Este navegador no admite notificaciones push. En iPhone, instala Astra en la pantalla de inicio primero." };
  if (pushSupport(env) === "unconfigured") return { ok: false, error: "Las notificaciones push aún no están configuradas en este despliegue." };
  const permission = await env.requestPermission();
  if (permission !== "granted") return { ok: false, error: "No diste permiso para mostrar notificaciones. Puedes activarlo en los ajustes del navegador." };
  const registration = await env.registration();
  if (!registration) return { ok: false, error: "Las notificaciones necesitan la versión instalable de Astra (HTTPS)." };
  try {
    const subscription = await registration.pushManager.getSubscription()
      ?? await registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: vapidKeyBytes(env.vapidKey) });
    return await savePush(client, subscription, env.timeZone(), prefs, language);
  } catch { return { ok: false, error: "No pudimos activar las notificaciones. Inténtalo de nuevo." }; }
}

export async function savePush(client: Client, subscription: PushSubscriptionLike, timeZone: string, prefs: NotificationPreferences, language: "es" | "en"): Promise<{ ok: true } | { ok: false; error: string }> {
  const keys = subscription.toJSON().keys ?? {};
  if (!keys.p256dh || !keys.auth) return { ok: false, error: "No pudimos activar las notificaciones. Inténtalo de nuevo." };
  const { error } = await client.rpc("save_push_subscription", { p_endpoint: subscription.endpoint, p_p256dh: keys.p256dh, p_auth: keys.auth,
    p_language: language, p_time_zone: timeZone, p_premieres: prefs.premieres, p_episodes: prefs.episodes, p_lists: prefs.lists });
  return error ? { ok: false, error: "No pudimos guardar tus preferencias de notificaciones. Inténtalo de nuevo." } : { ok: true };
}

/** Quita la suscripción del navegador y de la cuenta. */
export async function disablePush(client: Client, env: PushEnvironment | null): Promise<void> {
  const subscription = await (await env?.registration())?.pushManager.getSubscription();
  if (!subscription) return;
  await client.from("push_subscriptions").delete().eq("endpoint", subscription.endpoint);
  await subscription.unsubscribe().catch(() => false);
}

/** Actualiza categorías o idioma de una suscripción existente. */
export async function syncPush(client: Client, env: PushEnvironment | null, prefs: NotificationPreferences, language: "es" | "en") {
  const subscription = await (await env?.registration())?.pushManager.getSubscription();
  if (!subscription || !env) return { ok: true } as const;
  return savePush(client, subscription, env.timeZone(), prefs, language);
}

export function browserPushEnvironment(): PushEnvironment | null {
  if (typeof window === "undefined") return null;
  const supported = window.isSecureContext && "Notification" in window && "serviceWorker" in navigator && "PushManager" in window;
  return {
    vapidKey: process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY ?? "",
    permission: () => supported ? Notification.permission : "unsupported",
    requestPermission: () => Notification.requestPermission(),
    registration: async () => {
      if (!supported) return null;
      // En desarrollo no se registra sw.js: sin registro activo no hay push.
      const registration = await navigator.serviceWorker.getRegistration();
      return registration?.active ? registration as never : null;
    },
    timeZone: () => Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC",
  };
}
