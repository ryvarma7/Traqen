import type { NotificationPreferences } from "@/lib/notifications/types";

const BLOCKED_ERROR =
  "Notifications are blocked in this browser. Allow them in site settings, then try again.";

/** "twa" when running inside the Traqen Android TWA (standalone window or an
 *  android-app referrer), otherwise "web". */
export function detectPlatform(): "web" | "twa" {
  try {
    if (
      typeof matchMedia === "function" &&
      matchMedia("(display-mode: standalone)").matches
    ) {
      return "twa";
    }
    if (
      typeof document !== "undefined" &&
      typeof document.referrer === "string" &&
      document.referrer.startsWith("android-app://")
    ) {
      return "twa";
    }
  } catch {
    // Fall through to "web".
  }
  return "web";
}

export function pushSupport(): "unsupported" | "ready" {
  if (typeof navigator === "undefined") return "unsupported";
  if (!("serviceWorker" in navigator)) return "unsupported";
  if (typeof PushManager === "undefined") return "unsupported";
  if (typeof Notification === "undefined") return "unsupported";
  if (!process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY) return "unsupported";
  return "ready";
}

/** Decode a base64 / base64url VAPID key into raw bytes. Accepts missing
 *  padding and the URL-safe alphabet. */
export function urlBase64ToUint8Array(base64: string): Uint8Array<ArrayBuffer> {
  const normalized = base64.replace(/-/g, "+").replace(/_/g, "/");
  const padLength = (4 - (normalized.length % 4)) % 4;
  const padded = normalized + "=".repeat(padLength);
  const binary = atob(padded);
  const buffer = new ArrayBuffer(binary.length);
  const bytes = new Uint8Array(buffer);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

export function pushUiStatus(
  permission: NotificationPermission | "unsupported",
  subscribed: boolean,
  enabled: boolean
): { active: boolean; blocked: boolean } {
  return {
    active: permission === "granted" && subscribed && enabled,
    blocked: permission === "denied",
  };
}

/** Re-register the browser's existing subscription for the signed-in account.
 *  Running this when the modal opens reassigns a device that was previously
 *  subscribed under a different Google account (the RPC moves the endpoint). */
export async function syncSubscription(): Promise<void> {
  if (pushSupport() === "unsupported") return;
  try {
    const registration = await navigator.serviceWorker.getRegistration();
    const subscription = await registration?.pushManager.getSubscription();
    if (!subscription) return;
    await fetch("/api/notifications/subscribe", {
      method: "POST",
      credentials: "same-origin",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        ...subscription.toJSON(),
        platform: detectPlatform(),
        userAgent: navigator.userAgent,
      }),
    });
  } catch {
    // Best-effort reassignment; the toggle still registers on next click.
  }
}

export async function getPushState(): Promise<{
  permission: NotificationPermission | "unsupported";
  subscribed: boolean;
}> {
  if (pushSupport() === "unsupported") {
    return { permission: "unsupported", subscribed: false };
  }
  const permission = Notification.permission;
  try {
    const registration = await navigator.serviceWorker.getRegistration();
    const subscription = await registration?.pushManager.getSubscription();
    return { permission, subscribed: Boolean(subscription) };
  } catch {
    return { permission, subscribed: false };
  }
}

async function readError(response: Response, fallback: string): Promise<string> {
  try {
    const data = (await response.json()) as { error?: unknown };
    if (typeof data?.error === "string" && data.error) return data.error;
  } catch {
    // Non-JSON response.
  }
  return fallback;
}

/** Must be called from a user gesture: asks for permission, subscribes the
 *  service worker's PushManager and registers the subscription with the API. */
export async function enablePush(): Promise<{ error?: string }> {
  if (pushSupport() === "unsupported") {
    return { error: "This browser does not support push notifications." };
  }
  try {
    const permission = await Notification.requestPermission();
    if (permission !== "granted") {
      return { error: BLOCKED_ERROR };
    }

    const publicKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY ?? "";
    const registration = await navigator.serviceWorker.ready;
    const subscription =
      (await registration.pushManager.getSubscription()) ??
      (await registration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(publicKey),
      }));

    const response = await fetch("/api/notifications/subscribe", {
      method: "POST",
      credentials: "same-origin",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        ...subscription.toJSON(),
        platform: detectPlatform(),
        userAgent: navigator.userAgent,
      }),
    });
    if (!response.ok) {
      return { error: await readError(response, "Failed to enable notifications.") };
    }
    return {};
  } catch (error) {
    return {
      error:
        error instanceof Error && error.message
          ? error.message
          : "Failed to enable notifications.",
    };
  }
}

export async function disablePush(): Promise<{ error?: string }> {
  if (pushSupport() === "unsupported") return {};
  try {
    const registration = await navigator.serviceWorker.getRegistration();
    const subscription = await registration?.pushManager.getSubscription();
    if (subscription) {
      const endpoint = subscription.endpoint;
      await subscription.unsubscribe();
      const response = await fetch("/api/notifications/subscribe", {
        method: "DELETE",
        credentials: "same-origin",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ endpoint }),
      });
      if (!response.ok) {
        return { error: await readError(response, "Failed to disable notifications.") };
      }
    }
    return {};
  } catch {
    return { error: "Failed to disable notifications." };
  }
}

export async function sendTestNotification(): Promise<{ sent?: number; error?: string }> {
  try {
    const response = await fetch("/api/notifications/test", {
      method: "POST",
      credentials: "same-origin",
    });
    if (!response.ok) {
      return { error: await readError(response, "Failed to send test notification.") };
    }
    const data = (await response.json()) as { sent?: number };
    return { sent: typeof data.sent === "number" ? data.sent : 0 };
  } catch {
    return { error: "Failed to send test notification." };
  }
}

export async function fetchPreferences(): Promise<NotificationPreferences> {
  const response = await fetch("/api/notifications/preferences", {
    credentials: "same-origin",
    headers: { accept: "application/json" },
  });
  if (!response.ok) throw new Error(await readError(response, "Failed to load preferences."));
  return (await response.json()) as NotificationPreferences;
}

export async function savePreferences(
  prefs: NotificationPreferences
): Promise<{ error?: string }> {
  try {
    const response = await fetch("/api/notifications/preferences", {
      method: "PUT",
      credentials: "same-origin",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(prefs),
    });
    if (!response.ok) {
      return { error: await readError(response, "Failed to save preferences.") };
    }
    return {};
  } catch {
    return { error: "Failed to save preferences." };
  }
}
