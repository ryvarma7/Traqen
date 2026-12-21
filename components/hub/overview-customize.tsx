"use client";

import * as React from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  ChevronDown,
  ChevronUp,
  Columns2,
  Eye,
  EyeOff,
  RectangleHorizontal,
  SlidersHorizontal,
  X,
} from "lucide-react";
import { ModalShell } from "@/components/shared/modal-shell";
import { useMotionPreferences } from "@/components/shared/motion-provider";
import { useOverview } from "@/components/hub/overview-context";
import { haptics } from "@/lib/haptics";
import { useIsMobile } from "@/lib/hooks";
import { blurIn, blurInTransition } from "@/lib/motion";
import { OVERVIEW_SECTION_LABELS } from "@/lib/overview";
import { cn } from "@/lib/utils";

export function OverviewCustomize() {
  const isMobile = useIsMobile();
  const reducedMotion = useMotionPreferences();
  const { open, setOpen, order, hidden, half, toggleSection, toggleHalf, moveSection } =
    useOverview();

  return (
    <>
      <button
        type="button"
        onClick={() => {
          haptics.tap();
          setOpen(true);
        }}
        aria-haspopup="dialog"
        className="pill-btn min-h-11 justify-center sm:min-h-0"
      >
        <SlidersHorizontal className="h-3.5 w-3.5 shrink-0 text-muted-foreground" strokeWidth={1.75} />
        <span>Customize</span>
      </button>

      <ModalShell
        open={open}
        onClose={() => setOpen(false)}
        variant={isMobile ? "sheet" : "centered"}
      >
        <div className="flex max-h-[85dvh] flex-col">
          <div className="flex items-center justify-between gap-2.5 border-b border-white/10 px-5 py-4">
            <div className="flex items-center gap-2.5">
              <SlidersHorizontal className="h-4 w-4 text-muted-foreground" strokeWidth={1.75} />
              <h2 className="text-base font-semibold text-foreground">Customize overview</h2>
            </div>
            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-label="Close"
              className="-mr-2 flex h-11 w-11 items-center justify-center rounded-field text-muted-foreground transition-colors hover:bg-white/5 hover:text-foreground lg:h-9 lg:w-9"
            >
              <X className="h-4 w-4" strokeWidth={1.75} />
            </button>
          </div>

          <p className="px-5 pt-3 text-2xs text-muted-foreground">
            Choose which sections show, their order, and whether each takes half or
            full width. Two adjacent half-width sections sit side by side on
            desktop; otherwise a section stays full width.
          </p>

          <ul className="min-h-0 flex-1 overflow-y-auto px-3 py-3">
            <AnimatePresence initial={false}>
              {order.map((key, index) => {
                const visible = !hidden.has(key);
                return (
                  <motion.li
                    key={key}
                    layout={!reducedMotion}
                    initial={reducedMotion ? { opacity: 0 } : blurIn.initial}
                    animate={reducedMotion ? { opacity: 1 } : blurIn.animate}
                    exit={reducedMotion ? { opacity: 0 } : blurIn.exit}
                    transition={
                      reducedMotion
                        ? { duration: 0 }
                        : { ...blurInTransition, layout: blurInTransition }
                    }
                    className="flex flex-wrap items-center gap-1 rounded-field px-2 py-1 lg:flex-nowrap"
                  >
                    <span
                      className={cn(
                        "order-first w-full min-w-0 truncate text-sm lg:order-none lg:w-auto lg:flex-1",
                        visible ? "text-foreground" : "text-muted-foreground/60"
                      )}
                    >
                      {OVERVIEW_SECTION_LABELS[key]}
                    </span>

                    <button
                      type="button"
                      onClick={() => toggleSection(key)}
                      aria-pressed={visible}
                      aria-label={`${visible ? "Hide" : "Show"} ${OVERVIEW_SECTION_LABELS[key]}`}
                      className="flex h-11 w-11 shrink-0 items-center justify-center rounded-field text-muted-foreground transition-colors hover:bg-white/5 hover:text-foreground lg:h-9 lg:w-9"
                    >
                      {visible ? (
                        <Eye className="h-4 w-4" strokeWidth={1.75} />
                      ) : (
                        <EyeOff className="h-4 w-4" strokeWidth={1.75} />
                      )}
                    </button>

                    <button
                      type="button"
                      onClick={() => toggleHalf(key)}
                      aria-pressed={half.has(key)}
                      aria-label={`${OVERVIEW_SECTION_LABELS[key]}: ${half.has(key) ? "half width" : "full width"}`}
                      title={half.has(key) ? "Half width" : "Full width"}
                      className={cn(
                        "flex h-11 w-11 shrink-0 items-center justify-center rounded-field transition-colors hover:bg-white/5 hover:text-foreground lg:h-9 lg:w-9",
                        half.has(key) ? "text-foreground" : "text-muted-foreground/70"
                      )}
                    >
                      {half.has(key) ? (
                        <Columns2 className="h-4 w-4" strokeWidth={1.75} />
                      ) : (
                        <RectangleHorizontal className="h-4 w-4" strokeWidth={1.75} />
                      )}
                    </button>

                    <button
                      type="button"
                      onClick={() => moveSection(index, -1)}
                      disabled={index === 0}
                      aria-label={`Move ${OVERVIEW_SECTION_LABELS[key]} up`}
                      className="flex h-11 w-11 shrink-0 items-center justify-center rounded-field text-muted-foreground transition-colors hover:bg-white/5 hover:text-foreground disabled:opacity-30 disabled:hover:bg-transparent lg:h-9 lg:w-9"
                    >
                      <ChevronUp className="h-4 w-4" strokeWidth={1.75} />
                    </button>
                    <button
                      type="button"
                      onClick={() => moveSection(index, 1)}
                      disabled={index === order.length - 1}
                      aria-label={`Move ${OVERVIEW_SECTION_LABELS[key]} down`}
                      className="flex h-11 w-11 shrink-0 items-center justify-center rounded-field text-muted-foreground transition-colors hover:bg-white/5 hover:text-foreground disabled:opacity-30 disabled:hover:bg-transparent lg:h-9 lg:w-9"
                    >
                      <ChevronDown className="h-4 w-4" strokeWidth={1.75} />
                    </button>
                  </motion.li>
                );
              })}
            </AnimatePresence>
          </ul>
        </div>
      </ModalShell>
    </>
  );
}
