// AST-058: scheduled sender. Invoke with POST and header x-astra-cron (see supabase/README.md).
// AST-060: GET returns the public VAPID key so the app subscribes with the server's key pair.
// @ts-expect-error Deno resolves npm: specifiers; the repository typecheck does not.
import webpush from "npm:web-push@3.6.7";
import { createPushBackend, createPushHandler } from "../_shared/push-handler.ts";

declare const Deno: { env: { get(name: string): string | undefined }; serve(handler: (request: Request) => Promise<Response>): void };
let configured = false;
try {
  const subject = Deno.env.get("VAPID_SUBJECT"), publicKey = Deno.env.get("VAPID_PUBLIC_KEY"), privateKey = Deno.env.get("VAPID_PRIVATE_KEY");
  if (subject && publicKey && privateKey) { webpush.setVapidDetails(subject, publicKey, privateKey); configured = true; }
} catch { /* Missing or invalid server configuration must fail closed with 503. */ }
const backend = createPushBackend({ url: Deno.env.get("SUPABASE_URL") ?? "", serviceKey: Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "" });
Deno.serve(createPushHandler({ backend, secret: configured ? Deno.env.get("NOTIFICATIONS_CRON_SECRET") : undefined,
  publicKey: configured ? Deno.env.get("VAPID_PUBLIC_KEY") : undefined, send: async (subscription, message) => {
  try {
    await webpush.sendNotification({ endpoint: subscription.endpoint, keys: { p256dh: subscription.p256dh, auth: subscription.auth } },
      JSON.stringify({ title: message.title, body: message.body, url: message.url, tag: message.tag }), { TTL: 12 * 3600, urgency: "normal", timeout: 10000 });
    return "sent";
  } catch (error) {
    const status = (error as { statusCode?: number }).statusCode;
    return status === 404 || status === 410 ? "gone" : "failed";
  }
} }));
