"use client";

import * as React from "react";
import { useRouter } from "next/navigation";

/**
 * Prefetch a dynamic route on intent (hover, focus, touch start).
 *
 * Next.js skips automatic prefetch for dynamic routes without a `loading.tsx`
 * boundary, so every first click waits a full server round trip. Firing the
 * prefetch only on intent keeps idle page loads from rendering every nav
 * destination on the server while making the likely next click instant.
 */
export function usePrefetchOnIntent(href: string) {
  const router = useRouter();
  const prefetched = React.useRef(false);

  return React.useMemo(
    () => ({
      onMouseEnter: () => {
        if (prefetched.current) return;
        prefetched.current = true;
        router.prefetch(href, { kind: "full" });
      },
      onFocus: () => {
        if (prefetched.current) return;
        prefetched.current = true;
        router.prefetch(href, { kind: "full" });
      },
      onTouchStart: () => {
        if (prefetched.current) return;
        prefetched.current = true;
        router.prefetch(href, { kind: "full" });
      },
    }),
    [router, href]
  );
}
