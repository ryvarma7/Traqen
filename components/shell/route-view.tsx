import { ViewTransition } from "react";

/**
 * Route content handoff for the browser View Transitions API.
 *
 * Every route's `loading.tsx` skeleton and its real `page.tsx` content wrap
 * themselves in `RouteView`. Navigating between sections cross-fades the old
 * snapshot out while the new one fades and rises a few pixels in; when a
 * skeleton resolves to the real page, the skeleton exits the same way and the
 * content enters over it. The shell (sidebar, bars, progress bar) lives
 * outside this boundary, and the root cross-fade is disabled in globals.css,
 * so persistent chrome stays live and still.
 *
 * `default="none"` keeps unrelated transitions (revalidation, background
 * refreshes) from firing an animation.
 */
export function RouteView({ children }: { children: React.ReactNode }) {
  return (
    <ViewTransition enter="route-in" exit="route-out" default="none">
      {children}
    </ViewTransition>
  );
}
