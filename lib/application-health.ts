import { diffDaysISO, isValidDateOnly } from "@/lib/dates";
import type { Hackathon, InterviewRound, JobApplication } from "@/lib/types";

/** An application that has sat in an active status this many days without a
 *  scheduled follow-up is flagged as needing a nudge. */
export const STALE_DAYS = 14;

/** Alias kept as a named export so callers can read the threshold as a concept. */
export const staleThresholdDays = STALE_DAYS;

/** Job statuses where silence from the company is worth chasing. Terminal or
 *  pre-submission statuses (Saved, Offer, Rejected, Withdrawn) never go stale. */
export const ACTIVE_JOB_FOLLOW_UP_STATUSES: ReadonlySet<string> = new Set([
  "Applied",
  "Interview",
  "Shortlisted",
]);

/** Hackathon statuses where a nudge makes sense. */
export const ACTIVE_HACKATHON_FOLLOW_UP_STATUSES: ReadonlySet<string> = new Set([
  "Applied",
  "Shortlisted",
  "In progress",
]);

type AppliedLike = { applied_date: string | null; follow_up_date: string | null };

/** Whole days since `applied_date`, or null when the date is missing/invalid.
 *  Negative when the applied date is in the future. */
export function daysSinceApplied(
  job: Pick<AppliedLike, "applied_date">,
  todayISO: string
): number | null {
  if (!job.applied_date || !isValidDateOnly(job.applied_date)) return null;
  if (!isValidDateOnly(todayISO)) return null;
  return diffDaysISO(job.applied_date, todayISO);
}

/** True when a follow-up is already scheduled for today or later. */
function hasFutureFollowUp(job: Pick<AppliedLike, "follow_up_date">, todayISO: string): boolean {
  return Boolean(
    job.follow_up_date &&
      isValidDateOnly(job.follow_up_date) &&
      job.follow_up_date >= todayISO
  );
}

function isStale(
  job: Pick<AppliedLike, "applied_date" | "follow_up_date"> & { status: string },
  todayISO: string,
  activeStatuses: ReadonlySet<string>
): boolean {
  if (!activeStatuses.has(job.status)) return false;
  const days = daysSinceApplied(job, todayISO);
  if (days === null || days < STALE_DAYS) return false;
  if (hasFutureFollowUp(job, todayISO)) return false;
  return true;
}

/** True when a job application is past the stale threshold with no follow-up
 *  scheduled on or after today. */
export function isStaleApplication(
  job: Pick<JobApplication, "status" | "applied_date" | "follow_up_date">,
  todayISO: string
): boolean {
  return isStale(job, todayISO, ACTIVE_JOB_FOLLOW_UP_STATUSES);
}

/** True when a hackathon is past the stale threshold with no follow-up
 *  scheduled on or after today. */
export function isStaleHackathon(
  h: Pick<Hackathon, "status" | "applied_date" | "follow_up_date">,
  todayISO: string
): boolean {
  return isStale(h, todayISO, ACTIVE_HACKATHON_FOLLOW_UP_STATUSES);
}

type FollowUpItem = JobApplication | Hackathon;

function isJobApplication(item: FollowUpItem): item is JobApplication {
  return "company" in item;
}

/** Items from a mixed or single-type list that are flagged as stale. */
export function needsFollowUp<T extends FollowUpItem>(
  list: T[],
  todayISO: string
): T[] {
  return list.filter((item) =>
    isJobApplication(item)
      ? isStaleApplication(item, todayISO)
      : isStaleHackathon(item, todayISO)
  );
}

/** Plain-text follow-up message for a copy button. References the company and
 *  role (for jobs) or the hackathon name, and asks for a status update. */
export function buildFollowUpSuggestion(
  kind: "job" | "hackathon",
  name: string,
  role?: string | null
): string {
  const target = name.trim() || "there";
  if (kind === "job") {
    const roleText = role?.trim() ? ` for the ${role.trim()} role` : "";
    return [
      `Hello ${target} team,`,
      "",
      `I hope you are doing well. I wanted to follow up on my application${roleText} and check whether there is any update on where things stand.`,
      "",
      "Thank you for your time and consideration.",
    ].join("\n");
  }
  return [
    `Hello ${target} team,`,
    "",
    `I hope you are doing well. I wanted to follow up on my submission for ${target} and check whether there is any update on its status.`,
    "",
    "Thank you for your time and consideration.",
  ].join("\n");
}

const PENDING_OUTCOMES = new Set([
  "",
  "pending",
  "scheduled",
  "upcoming",
  "waiting",
  "to do",
]);

function isPendingOutcome(outcome: string | null | undefined): boolean {
  return PENDING_OUTCOMES.has((outcome ?? "").trim().toLowerCase());
}

/** Sort rounds chronologically without mutating the input; undated rounds go
 *  last while keeping their relative order. */
function sortedRounds(rounds: InterviewRound[]): InterviewRound[] {
  return [...rounds].sort((a, b) => {
    const da = a.date && isValidDateOnly(a.date) ? a.date : "";
    const db = b.date && isValidDateOnly(b.date) ? b.date : "";
    if (da === db) return 0;
    if (!da) return 1;
    if (!db) return -1;
    return da < db ? -1 : 1;
  });
}

export type InterviewSummary = {
  count: number;
  /** Outcome of the most recent round (by date), or null when none recorded. */
  lastOutcome: string | null;
  /** Earliest round whose outcome is still pending, or null. */
  nextPending: InterviewRound | null;
};

/** Pure summary of a job's logged interview rounds. */
export function interviewSummary(
  job: Pick<JobApplication, "interviews">
): InterviewSummary {
  const rounds = Array.isArray(job.interviews) ? job.interviews : [];
  if (rounds.length === 0) {
    return { count: 0, lastOutcome: null, nextPending: null };
  }
  const ordered = sortedRounds(rounds);
  const dated = ordered.filter((r) => r.date && isValidDateOnly(r.date));
  const latest = dated.length > 0 ? dated[dated.length - 1] : ordered[ordered.length - 1];
  const outcome = latest.outcome?.trim();
  return {
    count: rounds.length,
    lastOutcome: outcome ? outcome : null,
    nextPending: ordered.find((r) => isPendingOutcome(r.outcome)) ?? null,
  };
}
