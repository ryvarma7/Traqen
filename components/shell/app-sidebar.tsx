"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { motion } from "framer-motion";
import { Search } from "lucide-react";
import { NAV_ITEMS, isActiveRoute } from "@/components/shell/nav-items";
import { PrefetchLink } from "@/components/shell/prefetch-link";
import { ProfileMenu } from "@/components/shell/profile-menu";
import { openCommandPalette } from "@/components/shell/command-palette";
import { haptics } from "@/lib/haptics";

/**
 * Fixed left rail (md and up). One tonal step above the page base — the cards
 * inside the main column sit one step above this again.
 *
 * The logo lives here rather than in a top bar, so the brand, the nav and the
 * profile control all stay in the same column on every route.
 */
export function AppSidebar() {
  const pathname = usePathname();

  return (
    <aside className="hidden md:flex md:w-16 md:shrink-0 md:flex-col lg:w-64">
      <div className="sticky top-0 flex h-dvh flex-col px-2 py-5 lg:px-3">
        {/* Brand. The box stays pinned at 32px and the logo is centred inside it, so
            it renders larger while overflowing equally top and bottom — the
            layout footprint never changes, which keeps the nav below sitting
            exactly where it did. The wordmark is allowed to overflow into the
            rail's top padding; past 64px it would start touching the first
            nav item. */}
        <div className="mb-6 flex h-8 items-center justify-center px-1 lg:justify-start">
          <Link
            href="/"
            aria-label="Traqen home"
            className="flex items-center transition-opacity hover:opacity-80"
          >
            <Image
              src="/logo-main.svg"
              alt="Traqen"
              width={628}
              height={180}
              className="h-6 w-auto lg:h-9"
              unoptimized
              priority
            />
          </Link>
        </div>

        {/* Search / command palette trigger. Lives in the rail so it can
            never sit over the profile control pinned to the bottom. */}
        <motion.button
          whileTap={{ scale: 0.97 }}
          type="button"
          onClick={() => {
            haptics.tap();
            openCommandPalette();
          }}
          aria-label="Search or quick add (Ctrl+K)"
          title="Search (Ctrl+K)"
          className="nav-item mb-1 min-h-11 w-full justify-center border border-emerald-400/25 bg-emerald-400/[0.08] px-0 text-emerald-100/90 hover:bg-emerald-400/[0.13] lg:justify-start lg:px-2.5"
        >
          <Search className="h-4 w-4 shrink-0 text-emerald-300/90" strokeWidth={1.75} aria-hidden />
          <span className="hidden flex-1 truncate text-left lg:inline">Search</span>
          <kbd className="hidden rounded border border-emerald-400/25 bg-emerald-400/[0.06] px-1.5 py-0.5 font-sans text-2xs text-emerald-200/70 lg:inline">
            Ctrl K
          </kbd>
        </motion.button>

        {/* Primary nav */}
        <nav className="flex flex-col gap-0.5" aria-label="Main">
          {NAV_ITEMS.map(({ href, label, icon: Icon }) => {
            const active = isActiveRoute(pathname, href);
            return (
              <motion.div
                key={href}
                whileTap={{ scale: 0.97 }}
                onTap={() => haptics.tap()}
              >
                <PrefetchLink
                  href={href}
                  aria-current={active ? "page" : undefined}
                  aria-label={label}
                  title={label}
                  data-active={active}
                  className="nav-item min-h-11 justify-center px-0 lg:justify-start lg:px-2.5"
                >
                  <Icon className="h-4 w-4 shrink-0" strokeWidth={1.75} />
                  <span className="hidden truncate lg:inline">{label}</span>
                </PrefetchLink>
              </motion.div>
            );
          })}
        </nav>

        {/* Profile pinned to the bottom of the rail. Compact rail shows the
            icon-only avatar; the full rail shows the username row. */}
        <div className="mt-auto border-t border-white/[0.06] px-1 pt-3">
          <div className="hidden lg:block">
            <ProfileMenu variant="rail" />
          </div>
          <div className="flex justify-center lg:hidden">
            <ProfileMenu />
          </div>
        </div>
      </div>
    </aside>
  );
}