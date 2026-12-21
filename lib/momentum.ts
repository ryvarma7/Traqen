import { addDaysISO, dateKey, parseDateOnly } from "@/lib/dates";

/**
 * Gentle-momentum derivations for the hub.
 *
 * Everything here is pure and takes date-only "YYYY-MM-DD" keys, so the same
 * inputs always produce the same numbers on server and browser. Timestamps
 * (`updated_at`) are converted to local dates once, through
 * `localDateFromTimestamp`, at the edge.
 */

export type ActivityByDate = Record<string, number>;

export type HeatmapCell = {
  dateISO: string;
  count: number;
  level: 0 | 1 | 2 | 3 | 4;
};

/** One column per week, Monday (index 0) through Sunday (index 6). */
export type HeatmapWeek = HeatmapCell[];

export type ConsistencySummary = {
  activeDays: number;
  totalDays: number;
  percent: number;
};

export type WeeklyGoalProgress = {
  count: number;
  goal: number;
  percent: number;
  weekStart: string;
  weekEnd: string;
  met: boolean;
};

export type MomentumTaskRow = { status: string; updated_at: string | null };
export type MomentumTrackItemRow = { status: string; updated_at: string | null };
export type MomentumJobRow = {
  status: string;
  applied_date?: string | null;
  updated_at?: string | null;
};
export type MomentumHackathonRow = {
  status: string;
  applied_date?: string | null;
  updated_at?: string | null;
};

export type ActivitySourceRows = {
  tasks?: MomentumTaskRow[];
  trackItems?: MomentumTrackItemRow[];
  jobs?: MomentumJobRow[];
  hackathons?: MomentumHackathonRow[];
};

export type MomentumInput = {
  activityByDate: ActivityByDate;
  appliedDates: string[];
  weeklyGoal: number;
  weeks?: number;
  days?: number;
};

export type MomentumSummary = {
  heatmap: HeatmapWeek[];
  weeklyGoal: WeeklyGoalProgress;
  consistency: ConsistencySummary;
  currentStreak: number;
};

/** Job statuses that mean the application was actually submitted. */
export const SUBMITTED_JOB_STATUSES = new Set([
  "Applied",
  "Interview",
  "Shortlisted",
  "Offer",
  "Rejected",
]);

/** Hackathon statuses past "Saved" that mean it was submitted. */
export const SUBMITTED_HACKATHON_STATUSES = new Set([
  "Applied",
  "Shortlisted",
  "In progress",
  "Winner",
  "Not selected",
]);

/** Local calendar date ("YYYY-MM-DD") for a timestamptz string. Returns null
 *  for missing or unparseable input instead of producing "NaN-NaN-NaN". */
export function localDateFromTimestamp(iso: string | null | undefined): string | null {
  if (!iso) return null;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return null;
  return dateKey(d);
}

/** Monday of the week containing `dateISO` (weeks run Monday → Sunday). */
export function startOfWeekMonday(dateISO: string): string {
  const day = parseDateOnly(dateISO).getDay(); // 0 = Sun … 6 = Sat
  const offset = (day + 6) % 7; // Mon → 0, Sun → 6
  return addDaysISO(dateISO, -offset);
}

/** Activity count → heat level. 0=0, 1=1, 2=2-3, 3=4-6, 4=7+. */
export function heatLevel(count: number): HeatmapCell["level"] {
  if (!Number.isFinite(count) || count <= 0) return 0;
  if (count === 1) return 1;
  if (count <= 3) return 2;
  if (count <= 6) return 3;
  return 4;
}

function toActivityCounts(
  activityDates: string[] | ActivityByDate
): ActivityByDate {
  if (Array.isArray(activityDates)) {
    const counts: ActivityByDate = {};
    for (const d of activityDates) {
      if (!d) continue;
      counts[d] = (counts[d] ?? 0) + 1;
    }
    return counts;
  }
  return activityDates ?? {};
}

/**
 * Build the last `weeks` columns of a contribution heatmap, ending in the
 * Monday–Sunday week that contains `endISO`.
 *
 * Alignment choice: columns start on Monday and the final column is the
 * current week, so the rightmost column can contain days after `endISO`
 * (they stay level 0). Every column always has 7 cells.
 */
export function buildHeatmap(
  activityDates: string[] | ActivityByDate,
  endISO: string,
  weeks = 12
): HeatmapWeek[] {
  const counts = toActivityCounts(activityDates);
  const weekCount = Math.max(1, Math.floor(weeks));
  const endWeekStart = startOfWeekMonday(endISO);
  const firstWeekStart = addDaysISO(endWeekStart, -7 * (weekCount - 1));

  const columns: HeatmapWeek[] = [];
  for (let w = 0; w < weekCount; w++) {
    const column: HeatmapWeek = [];
    for (let d = 0; d < 7; d++) {
      const dateISO = addDaysISO(firstWeekStart, w * 7 + d);
      const count = counts[dateISO] ?? 0;
      column.push({ dateISO, count, level: heatLevel(count) });
    }
    columns.push(column);
  }
  return columns;
}

function resolveSubmittedDate(
  appliedDate: string | null | undefined,
  updatedAt: string | null | undefined
): string | null {
  if (appliedDate && /^\d{4}-\d{2}-\d{2}$/.test(appliedDate)) return appliedDate;
  return localDateFromTimestamp(updatedAt);
}

/**
 * Count completed activities per local date:
 * - tasks with status "Done" → updated_at local date
 * - track_items with status "Done" → updated_at local date
 * - job applications submitted (Applied/Interview/Shortlisted/Offer/Rejected)
 *   → applied_date, falling back to updated_at local date
 * - hackathons submitted → applied_date, falling back to updated_at local date
 *
 * Notes are intentionally excluded: the heatmap is about completions and
 * applications, not edits.
 */
export function collectActivityDates(rows: ActivitySourceRows): ActivityByDate {
  const counts: ActivityByDate = {};
  const bump = (dateISO: string | null) => {
    if (!dateISO) return;
    counts[dateISO] = (counts[dateISO] ?? 0) + 1;
  };

  for (const t of rows.tasks ?? []) {
    if (t.status === "Done") bump(localDateFromTimestamp(t.updated_at));
  }
  for (const item of rows.trackItems ?? []) {
    if (item.status === "Done") bump(localDateFromTimestamp(item.updated_at));
  }
  for (const job of rows.jobs ?? []) {
    if (SUBMITTED_JOB_STATUSES.has(job.status)) {
      bump(resolveSubmittedDate(job.applied_date, job.updated_at));
    }
  }
  for (const h of rows.hackathons ?? []) {
    if (SUBMITTED_HACKATHON_STATUSES.has(h.status)) {
      bump(resolveSubmittedDate(h.applied_date, h.updated_at));
    }
  }

  return counts;
}

/**
 * Applications submitted in the Monday–Sunday week containing `todayISO`
 * against the weekly goal. `percent` is clamped to 100; a goal of 0 yields 0.
 */
export function weeklyGoalProgress(
  appliedDates: string[],
  todayISO: string,
  goal: number
): WeeklyGoalProgress {
  const weekStart = startOfWeekMonday(todayISO);
  const weekEnd = addDaysISO(weekStart, 6);
  const safeGoal = Math.max(0, Math.floor(goal) || 0);
  let count = 0;
  for (const d of appliedDates) {
    if (d >= weekStart && d <= weekEnd) count++;
  }
  const percent =
    safeGoal > 0 ? Math.min(100, Math.round((count / safeGoal) * 100)) : 0;
  return {
    count,
    goal: safeGoal,
    percent,
    weekStart,
    weekEnd,
    met: safeGoal > 0 && count >= safeGoal,
  };
}

/**
 * "% of days active" over the trailing `days` window ending at `endISO`
 * (inclusive). Neutral by design — a missed day is just an inactive day, not
 * a reset.
 */
export function consistency(
  activityByDate: ActivityByDate,
  endISO: string,
  days = 30
): ConsistencySummary {
  const totalDays = Math.max(0, Math.floor(days));
  if (totalDays === 0) return { activeDays: 0, totalDays: 0, percent: 0 };
  let activeDays = 0;
  for (let i = 0; i < totalDays; i++) {
    const key = addDaysISO(endISO, -i);
    if ((activityByDate[key] ?? 0) > 0) activeDays++;
  }
  return {
    activeDays,
    totalDays,
    percent: Math.round((activeDays / totalDays) * 100),
  };
}

/** Consecutive active days ending today, or yesterday if today is still open.
 *  Optional context only — never surfaced as a punishing reset. */
export function currentStreak(
  activityByDate: ActivityByDate,
  endISO: string
): number {
  let cursor = endISO;
  if ((activityByDate[cursor] ?? 0) <= 0) cursor = addDaysISO(endISO, -1);
  let streak = 0;
  while ((activityByDate[cursor] ?? 0) > 0) {
    streak++;
    cursor = addDaysISO(cursor, -1);
  }
  return streak;
}

/** Bundle of everything the hub's Momentum card renders. */
export function momentumSummary(
  input: MomentumInput,
  todayISO: string
): MomentumSummary {
  return {
    heatmap: buildHeatmap(input.activityByDate, todayISO, input.weeks ?? 12),
    weeklyGoal: weeklyGoalProgress(
      input.appliedDates,
      todayISO,
      input.weeklyGoal
    ),
    consistency: consistency(input.activityByDate, todayISO, input.days ?? 30),
    currentStreak: currentStreak(input.activityByDate, todayISO),
  };
}
