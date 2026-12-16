"use client";

import * as React from "react";
import { AnimatePresence, motion } from "framer-motion";
import { createPortal } from "react-dom";
import { haptics } from "@/lib/haptics";
import { cn } from "@/lib/utils";
import { useMotionPreferences } from "@/components/shared/motion-provider";
import { blurIn, blurInTransition } from "@/lib/motion";

const spring = { type: "spring", stiffness: 380, damping: 34 } as const;

export function ModalShell({
  open,
  onClose,
  children,
  panelClassName,
  variant = "centered",
}: {
  open: boolean;
  onClose: () => void;
  children: React.ReactNode;
  panelClassName?: string;
  variant?: "centered" | "sheet";
}) {
  const reducedMotion = useMotionPreferences();
  const contentRef = React.useRef<HTMLDivElement>(null);
  const lastFocusedRef = React.useRef<HTMLElement | null>(null);
  const onCloseRef = React.useRef(onClose);
  onCloseRef.current = onClose;

  React.useEffect(() => {
    if (!open) return;

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    // Move focus into the dialog when it opens and return it on close.
    lastFocusedRef.current = document.activeElement as HTMLElement | null;
    const focusTimer = window.setTimeout(() => {
      const root = contentRef.current;
      if (!root) return;
      const focusable = root.querySelector<HTMLElement>(
        'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])'
      );
      (focusable ?? root).focus({ preventScroll: true });
    }, 0);

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.stopPropagation();
        onCloseRef.current();
        return;
      }
      if (event.key !== "Tab") return;
      const root = contentRef.current;
      if (!root) return;
      const focusables = Array.from(
        root.querySelectorAll<HTMLElement>(
          'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
        )
      ).filter((el) => el.offsetParent !== null);
      if (focusables.length === 0) return;
      const first = focusables[0];
      const last = focusables[focusables.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };
    document.addEventListener("keydown", onKeyDown);

    return () => {
      document.body.style.overflow = previousOverflow;
      window.clearTimeout(focusTimer);
      document.removeEventListener("keydown", onKeyDown);
      lastFocusedRef.current?.focus?.({ preventScroll: true });
    };
  }, [open]);

  // Haptic punctuation: a soft tick as sheets/modals arrive and dismiss.
  const prevOpen = React.useRef(open);
  React.useEffect(() => {
    if (prevOpen.current === open) return;
    prevOpen.current = open;
    if (open) haptics.open();
    else haptics.close();
  }, [open]);

  const content = (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={reducedMotion ? false : { opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: reducedMotion ? 0 : 0.2 }}
          className="fixed inset-0 z-50 overflow-y-auto"
        >
          <motion.div
            initial={reducedMotion ? false : { opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: reducedMotion ? 0 : 0.2 }}
            className="fixed inset-0 z-0 bg-black/70"
            onClick={onClose}
          />

          <div
            onClick={onClose}
            className={cn(
              "relative z-10 flex min-h-full",
              variant === "sheet"
                ? "items-end justify-center p-0 pb-[env(safe-area-inset-bottom)]"
                : "items-center justify-center p-4 pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)]"
            )}
          >
            <motion.div
              ref={contentRef}
              role="dialog"
              aria-modal="true"
              tabIndex={-1}
              initial={
                reducedMotion ? false : variant === "sheet"
                  ? { y: "100%" }
                  : blurIn.initial
              }
              animate={
                variant === "sheet"
                  ? { y: 0 }
                  : blurIn.animate
              }
              exit={
                reducedMotion ? { opacity: 0 } : variant === "sheet"
                  ? { y: "100%" }
                  : blurIn.exit
              }
              transition={reducedMotion ? { duration: 0 } : variant === "sheet" ? spring : blurInTransition}
              className={cn(
                "relative z-10 max-h-[90dvh] flex flex-col overflow-hidden glass-modal",
                variant === "sheet"
                  ? "w-full max-w-lg rounded-t-card rounded-b-none"
                  : "w-full max-w-lg rounded-card",
                panelClassName
              )}
              onClick={(e) => e.stopPropagation()}
            >
              {variant === "sheet" && (
                <div className="flex shrink-0 justify-center pb-1 pt-2" aria-hidden>
                  <span className="h-1 w-10 rounded-full bg-white/20" />
                </div>
              )}
              {children}
            </motion.div>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );

  if (typeof document === "undefined") return null;
  return createPortal(content, document.body);
}
