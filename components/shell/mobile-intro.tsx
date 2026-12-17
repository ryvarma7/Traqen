"use client";

import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { useIsMobile } from "@/lib/hooks";

const SEEN_KEY = "traqen:intro-seen";
/** The intro SVG is one 6s animation pass (statements → icon → wordmark → loader). */
const INTRO_MS = 6000;

/**
 * First-visit mobile splash intro. Plays the 390x844 animated SVG once,
 * full-screen, then fades out. Shown only below md and only once per device
 * ever (localStorage), and skipped entirely under reduced motion.
 */
export function MobileIntro() {
  const isMobile = useIsMobile();
  const [active, setActive] = useState(false);

  useEffect(() => {
    if (!isMobile) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    try {
      if (window.localStorage.getItem(SEEN_KEY) === "1") return;
      window.localStorage.setItem(SEEN_KEY, "1");
    } catch {
      // Storage blocked (private mode): fall through and show once this load.
    }
    setActive(true);
    const timer = window.setTimeout(() => setActive(false), INTRO_MS);
    return () => window.clearTimeout(timer);
  }, [isMobile]);

  // Lock page scroll while the overlay is up so touch drags don't move the app behind it.
  useEffect(() => {
    if (!active) return;
    const prev = document.documentElement.style.overflow;
    document.documentElement.style.overflow = "hidden";
    return () => {
      document.documentElement.style.overflow = prev;
    };
  }, [active]);

  return (
    <AnimatePresence>
      {active && (
        <motion.div
          initial={{ opacity: 1 }}
          exit={{ opacity: 0, filter: "blur(8px)", scale: 0.98 }}
          transition={{ duration: 0.25, ease: "easeOut" }}
          className="fixed inset-0 z-[200] flex items-center justify-center bg-black md:hidden"
          role="presentation"
          aria-hidden
        >
          {/* The SVG owns its own keyframe timeline; native <img> keeps it out of the JS bundle. */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/mobile-intro.svg"
            alt=""
            className="h-dvh w-full object-contain"
            draggable={false}
          />
        </motion.div>
      )}
    </AnimatePresence>
  );
}
