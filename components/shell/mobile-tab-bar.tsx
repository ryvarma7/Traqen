"use client";

import { usePathname } from "next/navigation";
import { motion } from "framer-motion";
import { NAV_ITEMS, isActiveRoute } from "@/components/shell/nav-items";
import { PrefetchLink } from "@/components/shell/prefetch-link";
import { useMotionPreferences } from "@/components/shared/motion-provider";
import { haptics } from "@/lib/haptics";
import { cn } from "@/lib/utils";

/**
 * Floating translucent tab bar (below md), where the sidebar is hidden.
 *
 * The create affordance is a floating "+" button (FabPlus) above the bar,
 * so the bar only holds destinations and every cell stays evenly sized.
 */
export function MobileTabBar() {
  const pathname = usePathname();
  const reducedMotion = useMotionPreferences();

  return (
    /* Outer wrapper owns the viewport anchoring; the bar inside is sized and
       centred. Doing `fixed inset-x-0` + a width + `mx-auto` on one element
       makes the bar's position depend on margin resolution, which is fragile
       when a page also has to scroll horizontally. */
    <div className="mobile-tab-bar-shell fixed inset-x-0 bottom-0 z-40 md:hidden">
      <nav
        aria-label="Main"
        className="bottom-bar mx-auto mb-3 flex w-[calc(100%-1.5rem)] max-w-md items-stretch gap-0.5 rounded-full px-1.5 py-1.5"
        style={{ boxShadow: "0 8px 32px -8px rgba(0,0,0,0.70)" }}
      >
        {NAV_ITEMS.map(({ href, label, short, icon: Icon }) => {
          const active = isActiveRoute(pathname, href);
          return (
            <motion.div
              key={href}
              whileTap={{ scale: 0.94 }}
              onTap={() => haptics.tap()}
              className="min-w-0 flex-1"
            >
              <PrefetchLink
                href={href}
                aria-current={active ? "page" : undefined}
                aria-label={label}
                title={label}
                onClick={(event) => {
                  // Re-tapping the active destination scrolls back to the top
                  // (Material nav-bar behaviour) instead of doing nothing.
                  if (active) {
                    event.preventDefault();
                    window.scrollTo({
                      top: 0,
                      behavior: reducedMotion ? "auto" : "smooth",
                    });
                  }
                }}
                className={cn(
                  "relative flex min-h-12 flex-col items-center justify-center gap-0.5 rounded-full px-1 py-1 transition-colors",
                  active ? "text-foreground" : "text-muted-foreground"
                )}
              >
                {active && (
                  <motion.span
                    layoutId="mobile-tab-active"
                    aria-hidden
                    transition={
                      reducedMotion
                        ? { duration: 0 }
                        : { type: "spring", stiffness: 420, damping: 34 }
                    }
                    className="absolute inset-0 rounded-full bg-foreground/[0.06]"
                  />
                )}
                <Icon
                  className={cn(
                    "relative z-10 h-4 w-4 shrink-0",
                    active && "text-accent"
                  )}
                  strokeWidth={1.75}
                />
                <span className="relative z-10 w-full truncate text-center text-[10px] font-medium leading-none">
                  {short}
                </span>
              </PrefetchLink>
            </motion.div>
          );
        })}
      </nav>
    </div>
  );
}
