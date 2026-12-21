"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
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
import { toast } from "sonner";
import { ModalShell } from "@/components/shared/modal-shell";
import { useMotionPreferences } from "@/components/shared/motion-provider";
import { saveOverviewPreferences } from "@/lib/actions/overview";
import { haptics } from "@/lib/haptics";
import { useIsMobile } from "@/lib/hooks";
import { blurIn, blurInTransition } from "@/lib/motion";
import {
  OVERVIEW_SECTION_LABELS,
  OVERVIEW_SECTION_KEYS,
  sanitizeOverviewHalf,
  sanitizeOverviewOrder,
  type OverviewSectionKey,
} from "@/lib/overview";
import { cn } from "@/lib/utils";

export type OverviewCustomizeProps = {
  initialHidden: string[];
  initialOrder: string[];
  initialHalf: string[];
};

/**
 * "Customize" trigger + modal for choosing which hub sections appear and in
 * what order. Changes save optimistically: local state updates instantly, the
 * server action queues in order, and a failed save reverts to the last
 * confirmed layout with an error toast.
 */
export function OverviewCustomize({
  initialHidden,
  initialOrder,
  initialHalf,
}: OverviewCustomizeProps) {
  const router = useRouter();
  const isMobile = useIsMobile();
  const reducedMotion = useMotionPreferences();

  const [open, setOpen] = React.useState(false);
  const [order, setOrder] = React.useState<OverviewSectionKey[]>(() =>
    sanitizeOverviewOrder(initialOrder) as OverviewSectionKey[]
  );
  const [hidden, setHidden] = React.useState<Set<OverviewSectionKey>>(
    () => new Set(initialHidden.filter(isSectionKey))
  );
  const [half, setHalf] = React.useState<Set<OverviewSectionKey>>(
    () => new Set(sanitizeOverviewHalf(initialHalf).filter(isSectionKey))
  );

  // Last layout the server confirmed; the rollback point on save failure.
  const savedRef = React.useRef({
    order: sanitizeOverviewOrder(initialOrder) as OverviewSectionKey[],
    hidden: new Set(initialHidden.filter(isSectionKey)),
    half: new Set(sanitizeOverviewHalf(initialHalf).filter(isSectionKey)),
  });
  const chainRef = React.useRef<Promise<void>>(Promise.resolve());
  const revisionRef = React.useRef(0);

  React.useEffect(() => {
    if (open) return;
    const nextOrder = sanitizeOverviewOrder(initialOrder) as OverviewSectionKey[];
    const nextHidden = new Set(initialHidden.filter(isSectionKey));
    const nextHalf = new Set(sanitizeOverviewHalf(initialHalf).filter(isSectionKey));
    savedRef.current = { order: nextOrder, hidden: nextHidden, half: nextHalf };
    setOrder(nextOrder);
    setHidden(nextHidden);
    setHalf(nextHalf);
  }, [initialOrder, initialHidden, initialHalf, open]);

  const persist = (
    nextOrder: OverviewSectionKey[],
    nextHidden: Set<OverviewSectionKey>,
    nextHalf: Set<OverviewSectionKey>
  ) => {
    const revision = ++revisionRef.current;
    const payload = {
      hidden: OVERVIEW_SECTION_KEYS.filter((k) => nextHidden.has(k)),
      order: nextOrder,
      half: OVERVIEW_SECTION_KEYS.filter((k) => nextHalf.has(k)),
    };

    chainRef.current = chainRef.current.then(async () => {
      let result: { error?: string };
      try {
        result = await saveOverviewPreferences(payload);
      } catch {
        result = { error: "We couldn't save your overview layout. Please try again." };
      }

      if (result.error) {
        if (revision === revisionRef.current) {
          setOrder(savedRef.current.order);
          setHidden(new Set(savedRef.current.hidden));
          setHalf(new Set(savedRef.current.half));
          haptics.error();
          toast.error(result.error);
        }
        return;
      }

      savedRef.current = { order: payload.order, hidden: new Set(payload.hidden), half: new Set(payload.half) };
      if (revision === revisionRef.current) {
        toast.success("Overview saved", { id: "overview-save" });
        router.refresh();
      }
    });
  };

  const toggleSection = (key: OverviewSectionKey) => {
    haptics.tap();
    const next = new Set(hidden);
    if (next.has(key)) next.delete(key);
    else next.add(key);
    setHidden(next);
    persist(order, next, half);
  };

  const toggleHalf = (key: OverviewSectionKey) => {
    haptics.tap();
    const next = new Set(half);
    if (next.has(key)) next.delete(key);
    else next.add(key);
    setHalf(next);
    persist(order, hidden, next);
  };

  const moveSection = (index: number, delta: -1 | 1) => {
    const target = index + delta;
    if (target < 0 || target >= order.length) return;
    haptics.tap();
    const next = [...order];
    [next[index], next[target]] = [next[target], next[index]];
    setOrder(next);
    persist(next, hidden, half);
  };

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

function isSectionKey(value: string): value is OverviewSectionKey {
  return (OVERVIEW_SECTION_KEYS as readonly string[]).includes(value);
}
