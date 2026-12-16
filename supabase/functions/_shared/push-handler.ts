// AST-058: scheduled Web Push. Plans today's episodes and premieres of followed titles and
// recent list invitations per subscription, sends each once and drops expired endpoints.
import type { CatalogScheduleEvent } from "./catalog-contract.ts";

export interface PushSubscriptionRow {
  id: string; userId: string; endpoint: string; p256dh: string; auth: string;
  language: "es" | "en"; timeZone: string; premieres: boolean; episodes: boolean; lists: boolean;
}
export interface PushCandidate {
  subscription: PushSubscriptionRow;
  titles: { id: string; name: string; mediaType: "movie" | "series" | "anime"; events: CatalogScheduleEvent[] | null }[];
  invitations: { listId: string; name: string }[];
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
  es: { release: "Se estrena hoy", seriesPremiere: "Estreno de la serie hoy", seasonPremiere: "Estreno de la T{season} hoy",
    episode: "Nuevo episodio hoy: T{season} · E{episode}", episodeNumber: "Nuevo episodio hoy: episodio {episode}", episodeAny: "Nuevo episodio hoy",
    invitationTitle: "Invitación a una lista", invitation: "Te invitaron a «{name}»." },
  en: { release: "Releases today", seriesPremiere: "Series premiere today", seasonPremiere: "Season {season} premieres today",
    episode: "New episode today: S{season} · E{episode}", episodeNumber: "New episode today: episode {episode}", episodeAny: "New episode today",
    invitationTitle: "List invitation", invitation: "You were invited to “{name}”." },
};
const fill = (text: string, vars: Record<string, string | number | null>) => text.replace(/\{(\w+)\}/g, (_, name) => String(vars[name] ?? ""));

/** Day (YYYY-MM-DD) of an instant in a time zone; invalid zones fall back to UTC. */
export function dayIn(instant: Date, timeZone: string): string {
  try { return new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).format(instant); }
  catch { return instant.toISOString().slice(0, 10); }
}

export function planNotifications(candidate: PushCandidate, now: Date): PushMessage[] {
  const { subscription } = candidate;
  const copy = COPY[subscription.language] ?? COPY.es;
  const today = dayIn(now, subscription.timeZone);
  const messages: PushMessage[] = [];
  for (const title of candidate.titles) {
    for (const event of Array.isArray(title.events) ? title.events : []) {
      const day = event.airingAt ? dayIn(new Date(event.airingAt), subscription.timeZone) : event.date;
      if (day !== today) continue;
      // An exact broadcast time is only announced once it has aired.
      if (event.airingAt && Date.parse(event.airingAt) > now.getTime()) continue;
      const premiere = event.kind === "release" || event.episode === 1;
      if (premiere ? !subscription.premieres : !subscription.episodes) continue;
      const body = event.kind === "release" ? (title.mediaType === "movie" ? copy.release : copy.seriesPremiere)
        : event.episode === 1 && event.season ? fill(copy.seasonPremiere, { season: event.season })
          : event.season && event.episode ? fill(copy.episode, { season: event.season, episode: event.episode })
            : event.episode ? fill(copy.episodeNumber, { episode: event.episode }) : copy.episodeAny;
      const key = `event:${title.id}:${event.kind}:${event.season ?? ""}:${event.episode ?? ""}:${day}`;
      messages.push({ key, title: title.name, body, url: "/#calendario", tag: key });
    }
  }
  if (subscription.lists) for (const invitation of candidate.invitations) {
    const key = `invitation:${invitation.listId}`;
    messages.push({ key, title: copy.invitationTitle, body: fill(copy.invitation, { name: invitation.name }), url: "/#listas", tag: key });
  }
  return messages.slice(0, 20);
}

const headers = { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" };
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

export function createPushHandler(options: { backend: PushBackend; send: PushSender; secret?: string; now?: () => Date }) {
  return async (request: Request): Promise<Response> => {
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
