// AST-058: scheduled sender. Invoke with POST and header x-astra-cron (see supabase/README.md).
// @ts-expect-error Deno resolves npm: specifiers; the repository typecheck does not.
import webpush from "npm:web-push@3.6.7";
import { createPushBackend, createPushHandler } from "../_shared/push-handler.ts";

declare const Deno: { env: { get(name: string): string | undefined }; serve(handler: (request: Request) => Promise<Response>): void };
webpush.setVapidDetails(Deno.env.get("VAPID_SUBJECT") ?? "mailto:astra@example.invalid",
  Deno.env.get("VAPID_PUBLIC_KEY") ?? "", Deno.env.get("VAPID_PRIVATE_KEY") ?? "");
const backend = createPushBackend({ url: Deno.env.get("SUPABASE_URL") ?? "", serviceKey: Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "" });
Deno.serve(createPushHandler({ backend, secret: Deno.env.get("NOTIFICATIONS_CRON_SECRET"), send: async (subscription, message) => {
  try {
    await webpush.sendNotification({ endpoint: subscription.endpoint, keys: { p256dh: subscription.p256dh, auth: subscription.auth } },
      JSON.stringify({ title: message.title, body: message.body, url: message.url, tag: message.tag }), { TTL: 12 * 3600, urgency: "normal" });
    return "sent";
  } catch (error) {
    const status = (error as { statusCode?: number }).statusCode;
    return status === 404 || status === 410 ? "gone" : "failed";
  }
} }));
