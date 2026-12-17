import * as webpush from "web-push";
import type { NotificationDraft, PushPayload } from "@/lib/notifications/types";

export function buildPushPayload(draft: NotificationDraft): PushPayload {
  return {
    id: draft.dedupeKey,
    type: draft.type,
    title: draft.title,
    body: draft.body,
    url: draft.url,
    tag: draft.dedupeKey,
    icon: "/icon-192.png",
    badge: "/icon-96.png",
  };
}

/** 404/410 means the endpoint is dead; 429/5xx/network may clear on its own;
 *  any other 4xx is a permanent rejection for this payload. */
export function classifyPushError(
  statusCode: number | undefined
): "gone" | "retry" | "drop" {
  if (statusCode === 404 || statusCode === 410) return "gone";
  if (statusCode === undefined || statusCode === 429 || statusCode >= 500) return "retry";
  return "drop";
}

/** Decide whether a claimed delivery row must be released for retry. A
 *  permanently rejected payload ("drop") or a successful send keeps the row;
 *  only when every attempt was retryable or gone is the next tick allowed
 *  to try again. */
export function shouldReleaseClaim(
  results: Array<"sent" | "gone" | "retry" | "drop">
): boolean {
  if (results.includes("sent") || results.includes("drop")) return false;
  return results.length > 0;
}

export type StoredSubscription = {
  id: string;
  endpoint: string;
  p256dh: string;
  auth: string;
};

let vapidConfigured = false;

function configureVapid(): boolean {
  // On Vercel only the NEXT_PUBLIC_ var is set (the public key is public),
  // so accept either server-side name.
  const publicKey =
    process.env.VAPID_PUBLIC_KEY ?? process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
  const privateKey = process.env.VAPID_PRIVATE_KEY;
  const subject = process.env.VAPID_SUBJECT;
  if (!publicKey || !privateKey || !subject) return false;
  if (!vapidConfigured) {
    webpush.setVapidDetails(subject, publicKey, privateKey);
    vapidConfigured = true;
  }
  return true;
}

export async function sendPushToSubscription(
  sub: StoredSubscription,
  payload: PushPayload
): Promise<"sent" | "gone" | "retry" | "drop"> {
  if (!configureVapid()) return "retry";
  try {
    await webpush.sendNotification(
      { endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth } },
      JSON.stringify(payload),
      { TTL: 86400, urgency: "high", timeout: 10000 }
    );
    return "sent";
  } catch (error) {
    const statusCode = (error as { statusCode?: number } | null)?.statusCode;
    return classifyPushError(statusCode);
  }
}
