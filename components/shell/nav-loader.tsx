"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import { LoadingBar } from "@/components/shared/loading-bar";
import { useMotionPreferences } from "@/components/shared/motion-provider";

/** How long a navigation must run before the bar is allowed to appear. A
 *  section change that resolves faster than this never shows it, so quick
 *  navigation doesn't flash. */
const APPEAR_AFTER = 120;

/** Floor on how long the bar stays once it is up, so it doesn't blink out on
 *  the same frame the new page paints. */
const MIN_VISIBLE = 320;

/** Backstop for a navigation that starts but never lands (cancelled, blocked,
 *  same-route click that fell through) — otherwise the bar would sit there. */
const WATCHDOG = 10_000;

const startListeners = new Set<() => void>();

/** Raises the progress bar for navigations the click capture below can't see —
 *  the `router.push` calls, which never produce an anchor click. */
export function beginNav() {
  startListeners.forEach((fn) => fn());
}

/**
 * Navigation progress bar.
 *
 * Deliberately not a `loading.tsx`: a route-level fallback replaces the page
 * tree, which takes the sidebar and tab bar down with it and reads as a cold
 * boot. And deliberately not a blurred veil: the live page underneath stays
 * mounted and readable, while a thin monochrome 2px bar at the viewport top
 * signals that the next route is resolving.
 *
 * Start is captured from anchor clicks plus {@link beginNav}; end is the
 * pathname committing.
 */
export function NavLoader() {
  const reducedMotion = useMotionPreferences();
  const pathname = usePathname();
  const [visible, setVisible] = useState(false);

  const appearTimer = useRef<number | null>(null);
  const hideTimer = useRef<number | null>(null);
  const watchdog = useRef<number | null>(null);
  const shownAt = useRef(0);

  const clear = useCallback((timer: React.MutableRefObject<number | null>) => {
    if (timer.current !== null) {
      window.clearTimeout(timer.current);
      timer.current = null;
    }
  }, []);

  const end = useCallback(() => {
    clear(appearTimer);
    clear(watchdog);
    const wait = Math.max(0, MIN_VISIBLE - (Date.now() - shownAt.current));
    clear(hideTimer);
    hideTimer.current = window.setTimeout(() => {
      hideTimer.current = null;
      setVisible(false);
    }, wait);
  }, [clear]);

  const begin = useCallback(() => {
    clear(appearTimer);
    clear(hideTimer);
    clear(watchdog);
    appearTimer.current = window.setTimeout(() => {
      appearTimer.current = null;
      shownAt.current = Date.now();
      setVisible(true);
      watchdog.current = window.setTimeout(end, WATCHDOG);
    }, APPEAR_AFTER);
  }, [clear, end]);

  // Anchor clicks — every <Link> in the sidebar, tab bar and card grids.
  useEffect(() => {
    const onClick = (event: MouseEvent) => {
      if (event.defaultPrevented || event.button !== 0) return;
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;

      const target = event.target as Element | null;
      // Controls can legally appear inside card links in the current UI. The
      // capture listener runs before the control's own onClick, so waiting for
      // preventDefault() there is too late: it would show the progress bar
      // for an action that never navigates.
      if (
        target?.closest(
          "button, input, textarea, select, option, [role=button], [role=checkbox], [role=switch], [contenteditable=true]"
        )
      ) {
        return;
      }

      const anchor = target?.closest("a");
      const href = anchor?.getAttribute("href");
      if (!anchor || !href || anchor.target === "_blank") return;
      if (href.startsWith("#") || href.startsWith("mailto:") || href.startsWith("tel:")) return;

      let url: URL;
      try {
        url = new URL(href, window.location.href);
      } catch {
        return;
      }
      if (url.origin !== window.location.origin) return;
      // Same page — a filter, an anchor or a no-op; the pathname won't change.
      if (
        url.pathname === window.location.pathname &&
        url.search === window.location.search
      ) {
        return;
      }
      begin();
    };

    document.addEventListener("click", onClick, true);
    return () => document.removeEventListener("click", onClick, true);
  }, [begin]);

  // Programmatic navigation.
  useEffect(() => {
    startListeners.add(begin);
    return () => {
      startListeners.delete(begin);
    };
  }, [begin]);

  // The new route committed — drop the bar.
  const isFirstRender = useRef(true);
  useEffect(() => {
    if (isFirstRender.current) {
      isFirstRender.current = false;
      return;
    }
    end();
  }, [pathname, end]);

  useEffect(
    () => () => {
      clear(appearTimer);
      clear(hideTimer);
      clear(watchdog);
    },
    [clear]
  );

  return (
    <AnimatePresence>
      {visible && (
        <motion.div
          key="nav-bar"
          initial={reducedMotion ? false : { opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: reducedMotion ? 0 : 0.15, ease: "easeOut" }}
          className="pointer-events-none fixed inset-x-0 top-0 z-[70]"
          role="status"
          aria-label="Loading"
          aria-busy="true"
        >
          <LoadingBar top className="h-0.5 w-full" />
        </motion.div>
      )}
    </AnimatePresence>
  );
}
