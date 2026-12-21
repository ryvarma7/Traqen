"use client";

import Image from "next/image";
import Link from "next/link";
import { Search } from "lucide-react";
import { ProfileMenu } from "@/components/shell/profile-menu";
import { openCommandPalette } from "@/components/shell/command-palette";
import { haptics } from "@/lib/haptics";

/**
 * Compact sticky header for phones, where the sidebar is hidden. Mirrors the
 * brand + profile pairing at the top of the desktop rail in a single row.
 */
export function MobileTopBar() {
  return (
    <div className="mobile-top-bar sticky top-0 z-30 -mx-4 mb-5 flex min-h-11 items-center justify-between gap-2 bg-background/90 px-4 pb-1 backdrop-blur-md md:hidden">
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
          className="h-6 w-auto"
          unoptimized
          priority
        />
      </Link>
      <div className="flex items-center gap-1">
        <button
          type="button"
          aria-label="Search or quick add"
          onClick={() => {
            haptics.tap();
            openCommandPalette();
          }}
          className="flex h-11 w-11 items-center justify-center rounded-full border border-success-border/60 bg-success-soft/25 text-success/80 transition-colors hover:bg-success-soft/40 hover:text-success"
        >
          <Search className="h-4 w-4 text-success/70" strokeWidth={1.75} aria-hidden />
        </button>
        <ProfileMenu />
      </div>
    </div>
  );
}
