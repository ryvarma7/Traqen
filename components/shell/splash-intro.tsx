"use client";

import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";

/** Per-session flag: sessionStorage keeps the intro to once per browser
 *  session, so every new session/tab plays it again while reloads within the
 *  same session don't. */
const SEEN_KEY = "traqen:intro-seen";
/** Both SVGs are one 6s animation pass (statements → icon → wordmark → loader). */
const INTRO_MS = 6000;
/** md breakpoint: phones get the portrait asset, tablets/laptops the wide one. */
const LAPTOP_QUERY = "(min-width: 768px)";

type Variant = "mobile" | "laptop";

/**
 * Session splash intro. Plays the animated SVG once, full-screen, over the app
 * while the app itself loads and renders underneath, then fades out.
 *
 * - Phones (`< md`) play `mobile-intro.svg` contained in the viewport.
 * - Tablets and laptops (`>= md`) play `laptop-intro.svg`, cover-fitted so
 *   portrait tablets and wide laptops both fill the screen (the artwork is
 *   centred on black, so the cover crop only trims empty margins).
 * - Shown once per browser session (sessionStorage), skipped under reduced
 *   motion.
 */
export function SplashIntro() {
  const [variant, setVariant] = useState<Variant | null>(null);

  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    try {
      if (window.sessionStorage.getItem(SEEN_KEY) === "1") return;
      window.sessionStorage.setItem(SEEN_KEY, "1");
    } catch {
      // Storage blocked (private mode): fall through and show once this load.
    }
    setVariant(window.matchMedia(LAPTOP_QUERY).matches ? "laptop" : "mobile");
  }, []);

  // Dismiss timer lives in its own effect so a re-run of the mount effect
  // (React StrictMode double-invoke in dev) can never leave the overlay up.
  useEffect(() => {
    if (!variant) return;
    const timer = window.setTimeout(() => setVariant(null), INTRO_MS);
    return () => window.clearTimeout(timer);
  }, [variant]);

  // Lock page scroll while the overlay is up so touch drags don't move the app behind it.
  useEffect(() => {
    if (!variant) return;
    const prev = document.documentElement.style.overflow;
    document.documentElement.style.overflow = "hidden";
    return () => {
      document.documentElement.style.overflow = prev;
    };
  }, [variant]);

  const laptop = variant === "laptop";

  return (
    <AnimatePresence>
      {variant && (
        <motion.div
          initial={{ opacity: 1 }}
          exit={{ opacity: 0, filter: "blur(8px)", scale: 0.98 }}
          transition={{ duration: 0.25, ease: "easeOut" }}
          className="fixed inset-0 z-[200] flex items-center justify-center overflow-hidden bg-black"
          role="presentation"
          aria-hidden
        >
          {/* The SVG owns its own keyframe timeline; native <img> keeps it out of the JS bundle. */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={laptop ? "/laptop-intro.svg" : "/mobile-intro.svg"}
            alt=""
            className={
              laptop
                ? "h-full w-full object-cover"
                : "h-dvh w-full object-contain"
            }
            draggable={false}
          />
        </motion.div>
      )}
    </AnimatePresence>
  );
}
