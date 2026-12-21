"use client";

import { useEffect } from "react";

// Registers the service worker so the app shell caches for fast launches.
// In development, unregister any leftover worker and clear its caches: the
// cache-first /_next/static strategy assumes hashed immutable build assets,
// but Turbopack dev chunk URLs are not content-hashed, so a cached chunk can
// disagree with freshly rendered HTML and cause hydration mismatches.
export default function ServiceWorkerRegister() {
  useEffect(() => {
    if (typeof window === "undefined" || !("serviceWorker" in navigator)) return;

    if (process.env.NODE_ENV === "development") {
      navigator.serviceWorker.getRegistrations().then((registrations) => {
        registrations.forEach((registration) => {
          void registration.unregister();
        });
      }).catch(() => {});
      if ("caches" in window) {
        caches.keys().then((keys) => {
          keys.forEach((key) => {
            void caches.delete(key);
          });
        }).catch(() => {});
      }
      return;
    }

    navigator.serviceWorker.register("/sw.js").catch(() => {
      // SW registration is a progressive enhancement — ignore failures.
    });
  }, []);

  return null;
}
