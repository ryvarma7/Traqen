"use client";

import * as React from "react";
import { createPortal } from "react-dom";
import { motion } from "framer-motion";
import { Plus } from "lucide-react";

/**
 * Floating circular "+" add button.
 *
 * Sits bottom-right on every viewport: on phones it floats clear above the
 * tab bar (so it never overlaps the nav destinations), on md+ it anchors to
 * the viewport corner. The tab bar no longer carries a "+", which keeps the
 * six destination cells evenly sized at narrow widths.
 *
 * Rendered through createPortal(document.body) so it escapes the transform /
 * filter containing block of PageTransition's animated wrapper — inside that
 * wrapper, `position: fixed` would anchor to <main> instead of the viewport
 * and ride down the page as the list grows. Portal to body keeps it pinned
 * bottom-right in every layout, desktop and mobile.
 */
export function FabPlus({
  label,
  onClick,
}: {
  label: string;
  onClick: () => void;
}) {
  const [mounted, setMounted] = React.useState(false);

  React.useEffect(() => setMounted(true), []);

  if (!mounted) return null;

  return createPortal(
    <motion.button
      whileTap={{ scale: 0.95 }}
      type="button"
      aria-label={label}
      onClick={onClick}
      className="glass-btn-base glass-btn-primary fixed bottom-[calc(env(safe-area-inset-bottom)+5.5rem)] right-4 z-30 flex h-12 w-12 items-center justify-center rounded-full shadow-lg md:bottom-6 md:right-6 md:h-14 md:w-14 lg:right-8"
    >
      <Plus className="h-5 w-5 md:h-6 md:w-6" />
    </motion.button>,
    document.body
  );
}