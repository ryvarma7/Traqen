import { addDaysISO, diffDaysISO, todayISO } from "@/lib/dates";
import type { LearningTrack, TrackItem, TrackPhase } from "@/lib/types";

/**
 * Pure derivations over a track's phases + items. Everything here is a
 * recomputation from the rows the page already fetched — no extra queries, no
 * stored state, so the same helpers are safe to call on every optimistic
 * update.
 *
 * "Current" is always derived: the first phase that still has an open item.
 * Nothing in the schema tracks it, so it can never drift out of sync.
 */

/** The fields a phase needs to be ordered and ranged. */
export type ProgressPhase = Pick<TrackPhase, "id" | "track_id" | "position">;

/** The fields a step needs to be ordered, dated and counted. */
export type ProgressItem = Pick<
  TrackItem,
  "id" | "track_id" | "phase_id" | "position" | "status" | "target_date" | "title"
>;

export type PhaseState = "done" | "current" | "upcoming";

export type PhaseProgress<
  P extends ProgressPhase = TrackPhase,
  I extends ProgressItem = TrackItem
> = {
  phase: P;
  /** 0-based position for the "Phase N" label. */
  index: number;
  /** Items in this phase, ordered by their stored position. */
  items: I[];
  done: number;
  total: number;
  state: PhaseState;
  /** Earliest/latest dated item in the phase — the phase's date range. */
  range: { first: string; last: string } | null;
};

/** Open = not done. Rows still sitting at "In progress" (a state the UI no
 *  longer offers, kept for data compatibility) count as open. */
function isOpen(item: { status: string }) {
  return item.status !== "Done";
}

/** Within a phase, the earliest deadline wins; undated steps sort last and
 *  fall back to their stored order. */
function byDueThenPosition(a: ProgressItem, b: ProgressItem) {
  const ad = a.target_date ?? "9999-12-31";
  const bd = b.target_date ?? "9999-12-31";
  if (ad !== bd) return ad < bd ? -1 : 1;
  return a.position - b.position;
}

/** Joins phases to their items and derives each phase's state and date range. */
export function buildPhaseProgress<
  P extends ProgressPhase = TrackPhase,
  I extends ProgressItem = TrackItem
>(phases: P[], items: I[]): PhaseProgress<P, I>[] {
  const byPhase = new Map<string, I[]>();
  for (const item of items) {
    const list = byPhase.get(item.phase_id);
    if (list) list.push(item);
    else byPhase.set(item.phase_id, [item]);
  }

  // A phase is "current" while it is the first one with work still open.
  const currentId = phases.find((phase) =>
    (byPhase.get(phase.id) ?? []).some(isOpen)
  )?.id;

  return phases.map((phase, index) => {
    const phaseItems = (byPhase.get(phase.id) ?? []).sort((a, b) => a.position - b.position);
    const total = phaseItems.length;
    const done = phaseItems.filter((i) => i.status === "Done").length;
    const dated = phaseItems
      .map((i) => i.target_date)
      .filter((d): d is string => Boolean(d))
      .sort();

    return {
      phase,
      index,
      items: phaseItems,
      done,
      total,
      state: (total > 0 && done === total
        ? "done"
        : phase.id === currentId
          ? "current"
          : "upcoming") as PhaseState,
      range: dated.length
        ? { first: dated[0], last: dated[dated.length - 1] }
        : null,
    };
  });
}

/** The task the user should do next: the first open item in phase order, and
 *  within that phase the earliest deadline. Null once everything is done. */
export function upNextItem<
  P extends ProgressPhase = TrackPhase,
  I extends ProgressItem = TrackItem
>(progress: PhaseProgress<P, I>[]): I | null {
  for (const p of progress) {
    const open = p.items.filter(isOpen);
    if (open.length === 0) continue;
    return [...open].sort(byDueThenPosition)[0];
  }
  return null;
}

/**
 * The next unfinished step for every active track.
 *
 * One step per track, and never more: an imported plan is a long ordered list
 * of dated steps, and surfacing all of them turns an action queue into a
 * syllabus and buries a real deadline behind it.
 *
 * The result is the same step the track's own page calls "up next", because
 * it is derived from the same ordering rather than a second, looser rule.
 * Completed and on-hold tracks are skipped — there is nothing to pick up.
 */
export function nextStepByTrack<
  P extends ProgressPhase = TrackPhase,
  I extends ProgressItem = TrackItem
>(
  tracks: Pick<LearningTrack, "id" | "status">[],
  phases: P[],
  items: I[]
): Map<string, I> {
  const phasesByTrack = new Map<string, P[]>();
  for (const phase of phases) {
    const list = phasesByTrack.get(phase.track_id);
    if (list) list.push(phase);
    else phasesByTrack.set(phase.track_id, [phase]);
  }

  const itemsByTrack = new Map<string, I[]>();
  for (const item of items) {
    const list = itemsByTrack.get(item.track_id);
    if (list) list.push(item);
    else itemsByTrack.set(item.track_id, [item]);
  }

  const next = new Map<string, I>();
  for (const track of tracks) {
    if (track.status === "Completed" || track.status === "On hold") continue;

    const trackPhases = (phasesByTrack.get(track.id) ?? []).sort(
      (a, b) => a.position - b.position
    );
    const step = upNextItem(
      buildPhaseProgress(trackPhases, itemsByTrack.get(track.id) ?? [])
    );
    if (step) next.set(track.id, step);
  }
  return next;
}

export type Pace = {
  /** Days past due on the worst overdue open task; 0 means on track. */
  behindDays: number;
  overdueCount: number;
};

/** Pace is measured purely off deadlines: an open task whose date has passed
 *  puts the track behind by however many days ago that was.
 *
 *  `today` is injectable so the result can be reasoned about without reading
 *  the wall clock; it defaults to the current local date. */
export function paceOf(
  items: TrackItem[],
  today: string = todayISO()
): Pace {
  let behindDays = 0;
  let overdueCount = 0;

  for (const item of items) {
    if (!isOpen(item) || !item.target_date) continue;
    const overdue = -diffDaysISO(today, item.target_date);
    if (overdue > 0) {
      overdueCount += 1;
      if (overdue > behindDays) behindDays = overdue;
    }
  }

  return { behindDays, overdueCount };
}

export type NextDue = { item: TrackItem; days: number };

/** The next deadline the user is actually racing: the earliest open date. A
 *  task still in the future wins over an already-overdue one; if everything
 *  is overdue we surface the least-bad one rather than nothing at all.
 *
 *  `today` is injectable so the result can be reasoned about without reading
 *  the wall clock; it defaults to the current local date. */
export function nextDueItem(
  items: TrackItem[],
  today: string = todayISO()
): NextDue | null {
  const dated = items
    .filter((i) => isOpen(i) && i.target_date)
    .sort(byDueThenPosition);
  if (dated.length === 0) return null;

  const upcoming = dated.find((i) => diffDaysISO(today, i.target_date!) >= 0);
  const item = upcoming ?? dated[dated.length - 1];
  return { item, days: diffDaysISO(today, item.target_date!) };
}

/**
 * The track the learner should pick up next.
 *
 * The most urgent one wins: a step that is already overdue beats a step
 * that is due tomorrow, and a step with no date comes last because nothing
 * is actually chasing it.
 */
export function focusTrack(
  nextSteps: Map<string, ProgressItem>
): { trackId: string; item: ProgressItem } | null {
  let focus: { trackId: string; item: ProgressItem } | null = null;

  for (const [trackId, item] of nextSteps) {
    if (!focus) {
      focus = { trackId, item };
      continue;
    }

    const itemDate = item.target_date ?? "9999-12-31";
    const focusDate = focus.item.target_date ?? "9999-12-31";
    if (
      itemDate < focusDate ||
      (itemDate === focusDate && trackId < focus.trackId)
    ) {
      focus = { trackId, item };
    }
  }

  return focus;
}

/**
 * The order a phase's steps end up in when one of them moves a place.
 *
 * Returns null when the move would leave the phase unchanged — the step is
 * already at the edge it was asked to move past, or it is not in the list at
 * all.
 */
export function moveWithinOrder(
  ids: string[],
  id: string,
  direction: "up" | "down"
): string[] | null {
  const index = ids.indexOf(id);
  if (index === -1) return null;

  const target = direction === "up" ? index - 1 : index + 1;
  if (target < 0 || target >= ids.length) return null;

  const next = [...ids];
  next.splice(index, 1);
  next.splice(target, 0, id);
  return next;
}

/**
 * "Reschedule remaining": anchor the first open dated task on `newStartISO`
 * and shift every other open dated task by the same number of days, which
 * preserves the relative spacing between tasks and across phase boundaries.
 * The client previews this; `rescheduleTrackItems` performs the same mapping
 * server-side.
 */
export function reschedulePreview(
  items: TrackItem[],
  newStartISO: string
): { count: number; delta: number } {
  const openDates = items
    .filter((i) => isOpen(i) && i.target_date)
    .map((i) => i.target_date!)
    .sort();

  if (openDates.length === 0) return { count: 0, delta: 0 };
  return {
    count: openDates.length,
    delta: diffDaysISO(openDates[0], newStartISO),
  };
}

/** itemId → new target_date for the shift `reschedulePreview` describes. */
export function applyReschedule(
  items: TrackItem[],
  newStartISO: string
): Map<string, string> {
  const { delta } = reschedulePreview(items, newStartISO);
  const next = new Map<string, string>();
  if (delta === 0) return next;

  for (const item of items) {
    if (!isOpen(item) || !item.target_date) continue;
    next.set(item.id, addDaysISO(item.target_date, delta));
  }
  return next;
}

/** Open steps scheduled for `today`, in plan order. */
export function todayItems<
  I extends Pick<TrackItem, "id" | "phase_id" | "position" | "status" | "target_date">
>(items: I[], today: string = todayISO()): I[] {
  return items
    .filter((i) => isOpen(i) && i.target_date === today)
    .sort((a, b) => a.position - b.position);
}

/** Open steps whose date is in the past, oldest first. */
export function overdueItems<
  I extends Pick<TrackItem, "id" | "phase_id" | "position" | "status" | "target_date">
>(items: I[], today: string = todayISO()): I[] {
  return items
    .filter((i) => isOpen(i) && i.target_date && i.target_date < today)
    .sort((a, b) => (a.target_date! < b.target_date! ? -1 : a.target_date! > b.target_date! ? 1 : a.position - b.position));
}

/** Sum of estimated_minutes over the given steps; null when none has an estimate. */
export function estimateMinutes(
  items: Array<Pick<TrackItem, "estimated_minutes">>
): number | null {
  let total = 0;
  let known = false;
  for (const item of items) {
    if (typeof item.estimated_minutes === "number" && item.estimated_minutes > 0) {
      total += item.estimated_minutes;
      known = true;
    }
  }
  return known ? total : null;
}

/** Compact human duration: 45m, 1h 30m, 2h. */
export function formatMinutes(minutes: number): string {
  if (minutes < 60) return `${minutes}m`;
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return m === 0 ? `${h}h` : `${h}h ${m}m`;
}
