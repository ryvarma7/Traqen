"use client";

import { AppSidebar } from "@/components/shell/app-sidebar";
import { MobileTabBar } from "@/components/shell/mobile-tab-bar";
import { MobileTopBar } from "@/components/shell/mobile-top-bar";
import { NavLoader } from "@/components/shell/nav-loader";

/**
 * App shell.
 *
 * Desktop (md and up): a fixed left rail plus a wide main column. Below md the
 * rail collapses into a compact top bar and a floating bottom tab bar.
 *
 * The shell lives in app/(app)/layout.tsx and mounts once per app visit, so
 * the sidebar, bars, mobile header and NavLoader persist across navigations.
 * Route content transitions are handled per page by `RouteView` (React's
 * `<ViewTransition>`), so this wrapper never replays an entrance animation on
 * a pathname change — only the content snapshots cross-fade inside <main>.
 */
export function PageTransition({ children }: { children: React.ReactNode }) {
  return (
    <div className="app-scene mx-auto flex w-full max-w-[1600px]">
      <AppSidebar />

      <main className="relative min-w-0 flex-1 px-4 pb-tabbar pt-5 sm:px-5 md:px-6 md:pb-16 md:pt-8 lg:px-8">
        <MobileTopBar />
        {children}
        <NavLoader />
      </main>

      <MobileTabBar />
    </div>
  );
}
