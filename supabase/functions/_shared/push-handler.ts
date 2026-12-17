// AST-058/AST-060: scheduled Web Push. Plans the reminders each device programmed (at release,
// minutes, hours or days before; per event type and per title) for followed titles, plus recent
// list invitations and friend requests. Sends each once and drops expired endpoints.
import type { CatalogScheduleEvent } from "./catalog-contract.ts";

/** Minutes relative to the release (negative = before). Same options as the app. */
export const REMINDER_OFFSETS = [0, -5, -10, -15, -30, -60, -120, -1440, -2880, -10080] as const;
export interface PushTiming { premieres: number[]; episodes: number[] }
export const DEFAULT_PUSH_TIMING: PushTiming = { premieres: [-60], episodes: [-60] };

export interface PushSubscriptionRow {
  id: string; userId: string; endpoint: string; p256dh: string; auth: string;
  language: "es" | "en"; timeZone: string; premieres: boolean; episodes: boolean; lists: boolean;
  friends?: boolean; timing?: PushTiming | null; titleTiming?: Record<string, number[]> | null;
}
export interface PushCandidate {
  subscription: PushSubscriptionRow;
  titles: { id: string; name: string; mediaType: "movie" | "series" | "anime"; events: CatalogScheduleEvent[] | null }[];
  invitations: { listId: string; name: string }[];
  friendRequests?: { userId: string; username: string }[];
}
export interface PushMessage { key: string; title: string; body: string; url: string; tag: string }
export interface PushBackend {
  candidates(): Promise<PushCandidate[]>;
  claim(userId: string, key: string): Promise<boolean>; // false if it was already sent
  release(userId: string, key: string): Promise<void>; // undo a claim when sending failed
  remove(subscriptionId: string): Promise<void>;
}
export type PushSender = (subscription: PushSubscriptionRow, message: PushMessage) => Promise<"sent" | "gone" | "failed">;

const COPY = {
  es: { release: "Estreno", seriesPremiere: "Estreno de la serie", seasonPremiere: "Estreno de la T{season}",
    episode: "T{season} · E{episode}", episodeNumber: "Episodio {episode}", episodeAny: "Nuevo episodio",
    today: "hoy", now: "ya disponible", minutes: "en {n} min", hours: "en {n} h", tomorrow: "mañana", days: "en {n} días", week: "en 1 semana",
    invitationTitle: "Invitación a una lista", invitation: "Te invitaron a «{name}».",
    friendTitle: "Solicitud de amistad", friend: "@{username} quiere ser tu amigo en Astra." },
  en: { release: "Release", seriesPremiere: "Series premiere", seasonPremiere: "Season {season} premiere",
    episode: "S{season} · E{episode}", episodeNumber: "Episode {episode}", episodeAny: "New episode",
    today: "today", now: "out now", minutes: "in {n} min", hours: "in {n} h", tomorrow: "tomorrow", days: "in {n} days", week: "in 1 week",
    invitationTitle: "List invitation", invitation: "You were invited to “{name}”.",
    friendTitle: "Friend request", friend: "@{username} wants to be your friend on Astra." },
};
const fill = (text: string, vars: Record<string, string | number | null>) => text.replace(/\{(\w+)\}/g, (_, name) => String(vars[name] ?? ""));

/** Release time used for date-only events (no exact broadcast time), in the device's zone. */
export const DATE_ONLY_HOUR = "09:00";
/** A reminder is sent if it became due within this window; the scheduler runs every 5 minutes. */
export const DUE_WINDOW_MS = 12 * 60 * 1000;

/** Day (YYYY-MM-DD) of an instant in a time zone; invalid zones fall back to UTC. */
export function dayIn(instant: Date, timeZone: string): string {
  try { return new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).format(instant); }
  catch { return instant.toISOString().slice(0, 10); }
}

/** Wall-clock date and time in a zone → UTC instant, DST-aware. Invalid zones use UTC. */
export function zonedInstant(date: string, time: string, timeZone: string): Date | null {
  const d = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date), t = /^(\d{2}):(\d{2})$/.exec(time);
  if (!d || !t) return null;
  const guess = Date.UTC(+d[1], +d[2] - 1, +d[3], +t[1], +t[2]);
  try {
    const format = new Intl.DateTimeFormat("en-US", { timeZone, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
    const offset = (instant: number) => {
      const parts = Object.fromEntries(format.formatToParts(new Date(instant)).filter(part => part.type !== "literal").map(part => [part.type, Number(part.value)]));
      return Date.UTC(parts.year, parts.month - 1, parts.day, parts.hour, parts.minute) - instant;
    };
    // Second pass corrects instants that cross a daylight-saving change.
    return new Date(guess - offset(guess - offset(guess)));
  } catch { return new Date(guess); }
}

const validOffsets = (value: unknown): number[] | null => Array.isArray(value)
  ? [...new Set(value.filter((offset): offset is number => (REMINDER_OFFSETS as readonly number[]).includes(offset)))] : null;

/** Offsets for one title: its own exception if any, otherwise the device's setting for the event type. */
export function offsetsFor(subscription: PushSubscriptionRow, titleId: string, premiere: boolean): number[] {
  const custom = validOffsets(subscription.titleTiming?.[titleId]);
  if (custom) return custom;
  const timing = subscription.timing ?? DEFAULT_PUSH_TIMING;
  return validOffsets(premiere ? timing.premieres : timing.episodes) ?? (premiere ? DEFAULT_PUSH_TIMING.premieres : DEFAULT_PUSH_TIMING.episodes);
}

function when(offset: number, timed: boolean, copy: typeof COPY.es) {
  const before = -offset;
  if (!timed) return before < 1440 ? copy.today : before < 2880 ? copy.tomorrow : before < 10080 ? fill(copy.days, { n: Math.round(before / 1440) }) : copy.week;
  if (before === 0) return copy.now;
  if (before < 60) return fill(copy.minutes, { n: before });
  if (before < 1440) return fill(copy.hours, { n: Math.round(before / 60) });
  return before < 2880 ? copy.tomorrow : before < 10080 ? fill(copy.days, { n: Math.round(before / 1440) }) : copy.week;
}

export function planNotifications(candidate: PushCandidate, now: Date): PushMessage[] {
  const { subscription } = candidate;
  const copy = COPY[subscription.language] ?? COPY.es;
  const messages: PushMessage[] = [];
  for (const title of candidate.titles) {
    for (const event of Array.isArray(title.events) ? title.events : []) {
      const premiere = event.kind === "release" || event.episode === 1;
      if (premiere ? !subscription.premieres : !subscription.episodes) continue;
      const exact = event.airingAt ? new Date(event.airingAt) : null;
      const base = exact && !Number.isNaN(exact.getTime()) ? exact : zonedInstant(event.date, DATE_ONLY_HOUR, subscription.timeZone);
      if (!base) continue;
      const label = event.kind === "release" ? (title.mediaType === "movie" ? copy.release : copy.seriesPremiere)
        : event.episode === 1 && event.season ? fill(copy.seasonPremiere, { season: event.season })
          : event.season && event.episode ? fill(copy.episode, { season: event.season, episode: event.episode })
            : event.episode ? fill(copy.episodeNumber, { episode: event.episode }) : copy.episodeAny;
      for (const offset of offsetsFor(subscription, title.id, premiere)) {
        const due = base.getTime() + offset * 60_000;
        if (due > now.getTime() || due <= now.getTime() - DUE_WINDOW_MS) continue;
        const key = `event:${title.id}:${event.kind}:${event.season ?? ""}:${event.episode ?? ""}:${event.date}:${offset}`;
        messages.push({ key, title: title.name, body: `${label} · ${when(offset, !!exact, copy)}`, url: "/#calendario", tag: key });
      }
    }
  }
  if (subscription.lists) for (const invitation of candidate.invitations) {
    const key = `invitation:${invitation.listId}`;
    messages.push({ key, title: copy.invitationTitle, body: fill(copy.invitation, { name: invitation.name }), url: "/#listas", tag: key });
  }
  if (subscription.friends !== false) for (const request of candidate.friendRequests ?? []) {
    const key = `friend:${request.userId}`;
    messages.push({ key, title: copy.friendTitle, body: fill(copy.friend, { username: request.username }), url: "/#perfil", tag: key });
  }
  return messages.slice(0, 20);
}

const headers = { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" };
const publicHeaders = { ...headers, "access-control-allow-origin": "*", "access-control-allow-methods": "GET, OPTIONS", "access-control-allow-headers": "apikey, authorization, content-type, x-client-info" };
function sameSecret(a: string, b: string) {
  if (!a || a.length !== b.length) return false;
  let diff = 0;
  for (let index = 0; index < a.length; index++) diff |= a.charCodeAt(index) ^ b.charCodeAt(index);
  return diff === 0;
}

// Only browser push services may receive outgoing requests from the scheduled sender.
export function validPushEndpoint(value: string): boolean {
  try {
    const url = new URL(value);
    if (url.protocol !== "https:" || url.username || url.password || url.port || url.hash) return false;
    return url.hostname === "fcm.googleapis.com" || url.hostname === "updates.push.services.mozilla.com"
      || url.hostname.endsWith(".push.apple.com") || url.hostname.endsWith(".notify.windows.com");
  } catch { return false; }
}

export function createPushHandler(options: { backend: PushBackend; send: PushSender; secret?: string; publicKey?: string; now?: () => Date }) {
  return async (request: Request): Promise<Response> => {
    // The VAPID public key is public by design: the app reads it here so subscriptions always
    // match the server's private key, without depending on a build-time variable.
    if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: publicHeaders });
    if (request.method === "GET") return options.publicKey
      ? Response.json({ publicKey: options.publicKey }, { headers: { ...publicHeaders, "cache-control": "public, max-age=300" } })
      : Response.json({ error: "not_configured" }, { status: 503, headers: publicHeaders });
    if (request.method !== "POST") return Response.json({ error: "method_not_allowed" }, { status: 405, headers });
    const secret = options.secret ?? "";
    if (!secret) return Response.json({ error: "not_configured" }, { status: 503, headers });
    if (!sameSecret(request.headers.get("x-astra-cron") ?? "", secret)) return Response.json({ error: "unauthorized" }, { status: 401, headers });
    const now = (options.now ?? (() => new Date()))();
    const result = { subscriptions: 0, sent: 0, skipped: 0, failed: 0, removed: 0 };
    for (const candidate of await options.backend.candidates()) {
      result.subscriptions++;
      if (!validPushEndpoint(candidate.subscription.endpoint)) { await options.backend.remove(candidate.subscription.id); result.removed++; continue; }
      for (const message of planNotifications(candidate, now)) {
        // One claim per device subscription: every device gets each notice exactly once.
        const key = `${candidate.subscription.id}:${message.key}`;
        if (!await options.backend.claim(candidate.subscription.userId, key)) { result.skipped++; continue; }
        let outcome: "sent" | "gone" | "failed";
        try { outcome = await options.send(candidate.subscription, message); } catch { outcome = "failed"; }
        if (outcome === "sent") result.sent++;
        else {
          await options.backend.release(candidate.subscription.userId, key);
          if (outcome === "gone") { await options.backend.remove(candidate.subscription.id); result.removed++; break; }
          result.failed++;
        }
      }
    }
    return Response.json(result, { headers });
  };
}

export function createPushBackend(options: { url: string; serviceKey: string; fetcher?: typeof fetch }): PushBackend {
  const fetcher = options.fetcher ?? fetch;
  const base = new URL(options.url);
  if (!options.serviceKey || !["http:", "https:"].includes(base.protocol)) throw new Error("Push server configuration is incomplete");
  const call = (path: string, init: RequestInit = {}) => fetcher(new URL(path, base), { ...init, signal: AbortSignal.timeout(10000), redirect: "error",
    headers: { "content-type": "application/json", apikey: options.serviceKey, authorization: `Bearer ${options.serviceKey}`, ...init.headers } });
  return {
    async candidates() {
      const response = await call("/rest/v1/rpc/push_candidates", { method: "POST", body: "{}" });
      if (!response.ok) throw new Error("push_candidates failed");
      const value = await response.json();
      return Array.isArray(value) ? value as PushCandidate[] : [];
    },
    async claim(userId, key) {
      const response = await call("/rest/v1/push_deliveries?on_conflict=user_id,event_key", { method: "POST",
        headers: { prefer: "resolution=ignore-duplicates,return=representation" }, body: JSON.stringify({ user_id: userId, event_key: key }) });
      if (!response.ok) return false;
      const rows = await response.json();
      return Array.isArray(rows) && rows.length > 0;
    },
    async release(userId, key) {
      await call(`/rest/v1/push_deliveries?user_id=eq.${encodeURIComponent(userId)}&event_key=eq.${encodeURIComponent(key)}`, { method: "DELETE" });
    },
    async remove(id) {
      await call(`/rest/v1/push_subscriptions?id=eq.${encodeURIComponent(id)}`, { method: "DELETE" });
    },
  };
}
