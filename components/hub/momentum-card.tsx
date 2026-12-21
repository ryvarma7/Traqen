"use client";

import * as React from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Minus, Pencil, Plus } from "lucide-react";
import { toast } from "sonner";
import { saveWeeklyGoal } from "@/lib/actions/momentum";
import { dateKey } from "@/lib/dates";
import { haptics } from "@/lib/haptics";
import {
  momentumSummary,
  type ActivityByDate,
  type HeatmapCell,
} from "@/lib/momentum";
import { blurIn, blurInTransition } from "@/lib/motion";
import { useMotionPreferences } from "@/components/shared/motion-provider";
import { cn } from "@/lib/utils";

export type MomentumCardProps = {
  activityByDate: ActivityByDate;
  appliedDates: string[];
  weeklyGoal: number;
  weeks?: number;
  days?: number;
};

const LEVEL_CLASS: Record<HeatmapCell["level"], string> = {
  0: "bg-white/[0.04]",
  1: "bg-white/15",
  2: "bg-white/30",
  3: "bg-white/50",
  4: "bg-white/80",
};

const WEEKDAY_TICKS: Record<number, string> = { 0: "Mon", 2: "Wed", 4: "Fri" };
const GOAL_MIN = 0;
const GOAL_MAX = 50;

function formatCellDate(dateISO: string): string {
  return new Date(`${dateISO}T00:00:00`).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
  });
}

/**
 * Gentle-momentum card: 12-week activity heatmap, a neutral weekly application
 * goal, and "% of days active". No streaks, no resets, no shame — an inactive
 * day is simply an empty square.
 */
export function MomentumCard({
  activityByDate,
  appliedDates,
  weeklyGoal,
  weeks = 12,
  days = 30,
}: MomentumCardProps) {
  const reducedMotion = useMotionPreferences();
  // Resolve "today" after mount so SSR and the browser cannot disagree when
  // they sit in different timezones.
  const [today, setToday] = React.useState<string | null>(null);
  React.useEffect(() => {
    setToday(dateKey(new Date()));
  }, []);

  const [goal, setGoal] = React.useState(weeklyGoal);
  React.useEffect(() => {
    setGoal(weeklyGoal);
  }, [weeklyGoal]);

  const [editing, setEditing] = React.useState(false);
  const [draft, setDraft] = React.useState(weeklyGoal);
  const [saving, setSaving] = React.useState(false);

  const summary = React.useMemo(
    () =>
      today
        ? momentumSummary({ activityByDate, appliedDates, weeklyGoal: goal, weeks, days }, today)
        : null,
    [activityByDate, appliedDates, goal, weeks, days, today]
  );

  const openEditor = () => {
    haptics.tap();
    setDraft(goal > 0 ? goal : 3);
    setEditing(true);
  };

  const stepDraft = (delta: number) => {
    haptics.tap();
    setDraft((v) => Math.min(GOAL_MAX, Math.max(GOAL_MIN, v + delta)));
  };

  const commit = async () => {
    if (saving) return;
    const next = Math.min(GOAL_MAX, Math.max(GOAL_MIN, Math.round(draft)));
    const previous = goal;
    setGoal(next);
    setEditing(false);
    setSaving(true);

    let result: { error?: string };
    try {
      result = await saveWeeklyGoal(next);
    } catch {
      result = { error: "We couldn't save your weekly goal. Please try again." };
    }
    setSaving(false);

    if (result.error) {
      setGoal(previous);
      haptics.error();
      toast.error(result.error);
      return;
    }
    haptics.success();
    toast(next > 0 ? `Weekly goal set to ${next}` : "Weekly goal cleared");
  };

  const totalActive = summary
    ? summary.heatmap.flat().filter((c) => c.count > 0).length
    : 0;

  return (
    <section className="panel mb-4 px-4 pt-4 md:px-5" aria-label="Momentum">
      <header className="mb-3 flex items-center justify-between gap-3">
        <h2 className="text-base font-medium tracking-tight text-foreground">
          Momentum
        </h2>
        {summary && (
          <span className="font-mono text-2xs tabular-nums text-muted-foreground/70">
            {summary.consistency.percent}% active
          </span>
        )}
      </header>

      {!summary ? (
        <div className="h-[168px]" aria-hidden />
      ) : (
        <div className="space-y-4 pb-1">
          {/* ── Heatmap ─────────────────────────────────────────────────── */}
          <div className="flex gap-2">
            <div className="flex shrink-0 flex-col gap-[3px] pt-px" aria-hidden>
              {Array.from({ length: 7 }, (_, row) => (
                <span
                  key={row}
                  className="flex h-3 items-center text-[9px] leading-none text-muted-foreground/50"
                >
                  {WEEKDAY_TICKS[row] ?? ""}
                </span>
              ))}
            </div>
            <div
              role="img"
              aria-label={`Activity heatmap for the last ${weeks} weeks: ${totalActive} active days`}
              className="flex gap-[3px]"
            >
              {summary.heatmap.map((week, w) => (
                <div key={w} className="flex flex-col gap-[3px]">
                  {week.map((cell) => (
                    <span
                      key={cell.dateISO}
                      title={`${formatCellDate(cell.dateISO)} — ${cell.count} ${cell.count === 1 ? "activity" : "activities"}`}
                      className={cn("h-3 w-3 rounded-[3px]", LEVEL_CLASS[cell.level])}
                    />
                  ))}
                </div>
              ))}
            </div>
          </div>

          {/* ── Weekly goal ─────────────────────────────────────────────── */}
          <div className="border-t border-white/[0.06] pt-3">
            <div className="flex items-center justify-between gap-3">
              <p className="text-sm text-foreground">
                {goal > 0 ? (
                  <>
                    <span className="font-mono tabular-nums">{summary.weeklyGoal.count}</span>
                    {" of "}
                    <span className="font-mono tabular-nums">{goal}</span>
                    {" applications this week"}
                  </>
                ) : (
                  "Set a weekly goal"
                )}
              </p>
              <button
                type="button"
                onClick={openEditor}
                aria-label="Edit weekly goal"
                aria-expanded={editing}
                className="-mr-2 flex h-11 w-11 shrink-0 items-center justify-center rounded-field text-muted-foreground transition-colors hover:bg-white/5 hover:text-foreground lg:h-8 lg:w-8"
              >
                <Pencil className="h-3.5 w-3.5" strokeWidth={1.75} />
              </button>
            </div>

            {goal > 0 && (
              <div className="mt-2 flex items-center gap-3">
                <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-white/10">
                  <span
                    className="block h-full rounded-full bg-white/80 transition-[width] duration-300 ease-out"
                    style={{ width: `${summary.weeklyGoal.percent}%` }}
                  />
                </span>
                <span className="font-mono text-2xs tabular-nums text-muted-foreground">
                  {summary.weeklyGoal.percent}%
                </span>
              </div>
            )}

            <AnimatePresence initial={false}>
              {editing && (
                <motion.div
                  initial={reducedMotion ? { opacity: 0 } : blurIn.initial}
                  animate={reducedMotion ? { opacity: 1 } : blurIn.animate}
                  exit={reducedMotion ? { opacity: 0 } : blurIn.exit}
                  transition={reducedMotion ? { duration: 0 } : blurInTransition}
                  className="mt-3 flex flex-wrap items-center gap-2"
                >
                  <div className="flex items-center gap-1 rounded-field bg-white/[0.04] p-1">
                    <button
                      type="button"
                      onClick={() => stepDraft(-1)}
                      disabled={draft <= GOAL_MIN}
                      aria-label="Decrease weekly goal"
                      className="flex h-11 w-11 items-center justify-center rounded-field text-muted-foreground transition-colors hover:bg-white/[0.06] hover:text-foreground disabled:opacity-30 lg:h-9 lg:w-9"
                    >
                      <Minus className="h-3.5 w-3.5" strokeWidth={2} />
                    </button>
                    <span
                      className="min-w-8 text-center font-mono text-sm tabular-nums text-foreground"
                      aria-live="polite"
                    >
                      {draft}
                    </span>
                    <button
                      type="button"
                      onClick={() => stepDraft(1)}
                      disabled={draft >= GOAL_MAX}
                      aria-label="Increase weekly goal"
                      className="flex h-11 w-11 items-center justify-center rounded-field text-muted-foreground transition-colors hover:bg-white/[0.06] hover:text-foreground disabled:opacity-30 lg:h-9 lg:w-9"
                    >
                      <Plus className="h-3.5 w-3.5" strokeWidth={2} />
                    </button>
                  </div>
                  <button
                    type="button"
                    onClick={() => void commit()}
                    disabled={saving}
                    className="pill-btn min-h-11 disabled:opacity-50 lg:min-h-0"
                  >
                    Save
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      haptics.tap();
                      setEditing(false);
                    }}
                    className="inline-flex min-h-11 items-center px-2 text-2xs font-medium text-muted-foreground transition-colors hover:text-foreground lg:min-h-0"
                  >
                    Cancel
                  </button>
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          {/* ── Consistency ─────────────────────────────────────────────── */}
          <p className="border-t border-white/[0.06] pt-3 text-2xs text-muted-foreground">
            Active{" "}
            <span className="font-mono tabular-nums text-foreground/80">
              {summary.consistency.activeDays}
            </span>{" "}
            of{" "}
            <span className="font-mono tabular-nums">
              {summary.consistency.totalDays}
            </span>{" "}
            days
          </p>
        </div>
      )}
    </section>
  );
}
