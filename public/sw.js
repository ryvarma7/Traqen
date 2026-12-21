// Traqen service worker — caches immutable static assets for fast launches.
// HTML, RSC payloads, and Supabase API calls are never cached because they can
// contain private, user-specific data.

const CACHE_NAME = "traqen-static-v4";

self.addEventListener("install", (event) => {
  // Precache nothing specific; static assets are cached on first visit.
  event.waitUntil(self.skipWaiting());
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key !== CACHE_NAME)
            .map((key) => caches.delete(key))
        )
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  const { request } = event;

  // Only handle same-origin GET requests.
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  // Never touch Supabase/auth traffic — always fresh.
  if (
    url.pathname.startsWith("/auth") ||
    url.pathname.includes("supabase") ||
    url.pathname.startsWith("/api")
  ) {
    return;
  }

  // Only cache immutable/static assets. HTML and RSC payloads contain
  // user-specific data and must never be reused across auth sessions.
  const isStaticAsset =
    url.pathname.startsWith("/_next/static/") ||
    /\.(?:css|js|woff2?|png|svg|ico)$/.test(url.pathname);
  if (!isStaticAsset) return;

  // Hashed build assets never change under the same URL, so serve them from
  // cache first: repeat launches and navigations skip the network entirely.
  const isImmutableAsset = url.pathname.startsWith("/_next/static/");
  if (isImmutableAsset) {
    event.respondWith(
      caches.match(request).then((cached) => {
        if (cached) return cached;
        return fetch(request)
          .then((response) => {
            if (response.ok) {
              const copy = response.clone();
              event.waitUntil(
                caches.open(CACHE_NAME).then((cache) => cache.put(request, copy))
              );
            }
            return response;
          })
          .catch(() => Response.error());
      })
    );
    return;
  }

  // Other static assets (icons, svg artwork): network-first, cache only
  // successful static responses.
  event.respondWith(
    fetch(request)
      .then((response) => {
        const contentType = response.headers.get("content-type") || "";
        const cacheable =
          response.ok &&
          !contentType.includes("text/html") &&
          !contentType.includes("text/x-component");
        if (cacheable) {
          const copy = response.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(request, copy));
        }
        return response;
      })
      .catch(() =>
        caches.match(request).then((cached) => {
          if (cached) return cached;
          return Response.error();
        })
      )
  );
});

// Push notifications -------------------------------------------------------
// The worker is shared by the browser tab and the Android TWA. Payloads come
// from Traqen's own dispatch route, but anything arriving over Push is still
// treated as untrusted: a malformed payload shows a generic notice, and a
// non-same-origin URL is refused rather than opened.

function safePath(value) {
  return typeof value === "string" && value.startsWith("/") && !value.startsWith("//")
    ? value
    : "/";
}

self.addEventListener("push", (event) => {
  let data = null;
  try {
    data = event.data ? event.data.json() : null;
  } catch {
    data = null;
  }
  if (!data || typeof data !== "object") {
    data = { title: "Traqen", body: "You have a new notification.", url: "/", tag: "traqen" };
  }
  const title = typeof data.title === "string" && data.title ? data.title : "Traqen";
  const body =
    typeof data.body === "string" && data.body
      ? data.body
      : "You have a new notification.";
  const url = safePath(data.url);
  const dedupeKey = typeof data.tag === "string" && data.tag ? data.tag : "";
  event.waitUntil(
    self.registration.showNotification(title, {
      body,
      icon: typeof data.icon === "string" && data.icon ? data.icon : "/icon-192.png",
      badge: typeof data.badge === "string" && data.badge ? data.badge : "/icon-96.png",
      tag: data.tag,
      data: { url, dedupeKey },
      renotify: false,
      actions: [
        { action: "snooze-1h", title: "Snooze 1h" },
        { action: "snooze-tomorrow", title: "Tomorrow" },
      ],
    })
  );
});

const SNOOZE_PRESETS = {
  "snooze-10m": "10m",
  "snooze-1h": "1h",
  "snooze-tomorrow": "tomorrow",
};

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const data = event.notification.data || {};
  const preset = typeof event.action === "string" ? SNOOZE_PRESETS[event.action] : undefined;
  if (preset) {
    const dedupeKey = typeof data.dedupeKey === "string" ? data.dedupeKey : "";
    if (dedupeKey) {
      event.waitUntil(
        fetch("/api/notifications/snooze", {
          method: "POST",
          credentials: "same-origin",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ dedupeKey, preset }),
        }).catch(() => {})
      );
    }
    return;
  }
  const origin = self.location.origin;
  const path = safePath(data.url);
  const target = new URL(path, origin);
  if (target.origin !== origin) return;

  event.waitUntil(
    self.clients
      .matchAll({ type: "window", includeUncontrolled: true })
      .then((clients) => {
        const existing = clients.find((client) => client.url.startsWith(origin));
        if (existing) {
          const stripHash = (value) => value.split("#")[0];
          const sameTarget = stripHash(existing.url) === stripHash(target.href);
          if (sameTarget) return existing.focus();
          return existing.focus().then(() => existing.navigate(target.href));
        }
        return self.clients.openWindow(target.href);
      })
  );
});

self.addEventListener("pushsubscriptionchange", (event) => {
  if (!event.newSubscription) return;
  const body = JSON.stringify({
    oldEndpoint: event.oldSubscription ? event.oldSubscription.endpoint : null,
    subscription: event.newSubscription.toJSON(),
  });
  event.waitUntil(
    fetch("/api/notifications/resubscribe", {
      method: "POST",
      credentials: "same-origin",
      headers: { "content-type": "application/json" },
      body,
    }).catch(() => {})
  );
});
