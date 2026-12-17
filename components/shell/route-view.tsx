import { ViewTransition } from "react";

/**
 * Route content handoff for the browser View Transitions API.
 *
 * Each route's real `page.tsx` content wraps itself in `RouteView`. Navigating
 * between sections cross-fades the old content snapshot out while the new one
 * fades and rises a few pixels in. The shell (sidebar, mobile top bar, tab bar,
 * progress bar) lives outside this boundary, and both root snapshots are hidden
 * in globals.css, so the live shell keeps rendering underneath and interactive
 * during the change — the tab bar's active pill animates instead of freezing.
 *
 * There are deliberately no route-level `loading.tsx` files: a Suspense
 * fallback replaces the page tree and makes a section change read as a cold
 * refresh. NavLoader's top bar covers slow navigations instead.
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
