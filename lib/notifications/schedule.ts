import { addDaysISO, diffDaysISO } from "@/lib/dates";
import { ACTIVE_HACKATHON_STATUSES, ACTIVE_JOB_STATUSES } from "@/lib/types";
import type {
  NotificationDraft,
  NotificationEventType,
  NotificationPreferences,
} from "@/lib/notifications/types";

/** Local date and hour in the user's timezone; invalid zones fall back to UTC. */
export function localParts(
  now: Date,
  timeZone: string
): { dateISO: string; hour: number } {
  let formatter: Intl.DateTimeFormat;
  try {
    formatter = new Intl.DateTimeFormat("en-CA", {
      timeZone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      hourCycle: "h23",
    });
  } catch {
    formatter = new Intl.DateTimeFormat("en-CA", {
      timeZone: "UTC",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      hourCycle: "h23",
    });
  }
  const parts = formatter.formatToParts(now);
  const get = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((part) => part.type === type)?.value ?? "";
  const dateISO = `${get("year")}-${get("month")}-${get("day")}`;
  const hour = Number(get("hour")) % 24;
  return { dateISO, hour };
}

export type ScheduleInput = {
  tasks: Array<{
    id: string;
    title: string;
    status: string;
    due_date: string | null;
  }>;
  applications: Array<{
    id: string;
    company: string;
    role_type: string | null;
    status: string;
    deadline: string | null;
    follow_up_date: string | null;
  }>;
  hackathons: Array<{
    id: string;
    hackathon_name: string;
    status: string;
    deadline: string | null;
    follow_up_date: string | null;
  }>;
  trackItems: Array<{
    id: string;
    track_id: string;
    title: string;
    status: string;
    target_date: string | null;
  }>;
  prefs: NotificationPreferences;
  now: Date;
};

function duePhrase(localDateISO: string, dueDate: string): string {
  if (localDateISO > dueDate) return "overdue";
  const days = diffDaysISO(localDateISO, dueDate);
  if (days <= 0) return "today";
  if (days === 1) return "tomorrow";
  return `in ${days} days`;
}

/** Titles per event type. `task.due` says "due"; the other events append the
 *  phase to the noun phrase ("Application deadline tomorrow"). */
function titleFor(type: NotificationEventType, phrase: string): string {
  switch (type) {
    case "task.due":
      return phrase === "overdue" ? "Task overdue" : `Task due ${phrase}`;
    case "application.deadline":
      return `Application deadline ${phrase}`;
    case "application.follow_up":
      return `Follow up on application ${phrase}`;
    case "hackathon.deadline":
      return `Hackathon deadline ${phrase}`;
    case "hackathon.follow_up":
      return `Follow up on hackathon ${phrase}`;
    case "track.step_due":
      return `Learning step due ${phrase}`;
    case "daily.summary":
      return "Daily summary";
  }
}

/** Every notification whose scheduled local date has arrived for this user,
 *  sorted by scheduled date then dedupe key. Pure: reads only `input.now`. */
export function collectDueNotifications(input: ScheduleInput): NotificationDraft[] {
  const { prefs, now } = input;
  if (!prefs.enabled) return [];

  const { dateISO: localDateISO, hour: localHour } = localParts(now, prefs.timezone);

  const drafts: NotificationDraft[] = [];
  const offsets = [...prefs.reminder_offsets].sort((a, b) => a - b);

  const consider = (
    category: keyof NotificationPreferences,
    type: NotificationEventType,
    entityId: string,
    dueDate: string | null,
    body: string,
    url: string
  ) => {
    if (!prefs[category] || !dueDate) return;
    // Only the most imminent reminder that has come due fires: a later
    // offset supersedes earlier ones, so catch-up never sends a stale
    // "3 days left" reminder after "tomorrow" was already due.
    const offset = offsets.find(
      (candidate) => addDaysISO(dueDate, -candidate) <= localDateISO
    );
    if (offset === undefined) return;
    const scheduledDate = addDaysISO(dueDate, -offset);
    const sameDayReady = localDateISO === scheduledDate && localHour >= prefs.remind_hour;
    const catchUp = localDateISO > scheduledDate;
    if (!sameDayReady && !catchUp) return;

    const phrase = duePhrase(localDateISO, dueDate);
    const dedupeKey =
      offset === 0
        ? `${type}:${entityId}:${dueDate}`
        : `${type}:${entityId}:${dueDate}:${offset}d`;
    drafts.push({
      dedupeKey,
      type,
      title: titleFor(type, phrase),
      body,
      url,
      tag: dedupeKey,
      scheduledDate,
    });

    // Repeat-until-done: once the item is strictly past its due date and its
    // scheduled reminder day, nudge once per local day at the reminder hour.
    // The per-day suffix keeps each day's nudge distinct from the original.
    if (
      prefs.overdue_nag &&
      localDateISO > dueDate &&
      localDateISO > scheduledDate &&
      localHour >= prefs.remind_hour
    ) {
      const nagKey = `${type}:${entityId}:${dueDate}:overdue:${localDateISO}`;
      drafts.push({
        dedupeKey: nagKey,
        type,
        title: titleFor(type, "overdue"),
        body,
        url,
        tag: nagKey,
        scheduledDate: localDateISO,
      });
    }
  };

  for (const task of input.tasks) {
    if (task.status === "Done") continue;
    consider("tasks", "task.due", task.id, task.due_date, task.title, "/tasks");
  }

  for (const app of input.applications) {
    if (!ACTIVE_JOB_STATUSES.has(app.status)) continue;
    const body = app.role_type ? `${app.company} — ${app.role_type}` : app.company;
    consider("job_applications", "application.deadline", app.id, app.deadline, body, "/applications");
    consider(
      "job_applications",
      "application.follow_up",
      app.id,
      app.follow_up_date,
      app.company,
      "/applications"
    );
  }

  for (const hack of input.hackathons) {
    if (!ACTIVE_HACKATHON_STATUSES.has(hack.status)) continue;
    consider(
      "hackathons",
      "hackathon.deadline",
      hack.id,
      hack.deadline,
      hack.hackathon_name,
      "/applications?tab=hackathons"
    );
    consider(
      "hackathons",
      "hackathon.follow_up",
      hack.id,
      hack.follow_up_date,
      hack.hackathon_name,
      "/applications?tab=hackathons"
    );
  }

  for (const item of input.trackItems) {
    if (item.status === "Done") continue;
    consider(
      "track_steps",
      "track.step_due",
      item.id,
      item.target_date,
      item.title,
      `/tracks/${item.track_id}`
    );
  }

  const dueDates: string[] = [];
  const addDate = (category: keyof NotificationPreferences, date: string | null) => {
    if (!prefs[category] || !date) return;
    dueDates.push(date);
  };
  for (const task of input.tasks) {
    if (task.status !== "Done") addDate("tasks", task.due_date);
  }
  for (const app of input.applications) {
    if (!ACTIVE_JOB_STATUSES.has(app.status)) continue;
    addDate("job_applications", app.deadline);
    addDate("job_applications", app.follow_up_date);
  }
  for (const hack of input.hackathons) {
    if (!ACTIVE_HACKATHON_STATUSES.has(hack.status)) continue;
    addDate("hackathons", hack.deadline);
    addDate("hackathons", hack.follow_up_date);
  }
  for (const item of input.trackItems) {
    if (item.status !== "Done") addDate("track_steps", item.target_date);
  }

  if (prefs.daily_summary && localHour >= prefs.remind_hour) {
    const overdue = dueDates.filter((date) => date < localDateISO).length;
    const dueToday = dueDates.filter((date) => date === localDateISO).length;
    const upcoming = dueDates.filter(
      (date) => date > localDateISO && diffDaysISO(localDateISO, date) <= 7
    ).length;
    const parts: string[] = [];
    if (overdue > 0) parts.push(`${overdue} overdue`);
    if (dueToday > 0) parts.push(`${dueToday} due today`);
    if (upcoming > 0) parts.push(`${upcoming} upcoming`);
    if (parts.length > 0) {
      const dedupeKey = `daily.summary:${localDateISO}`;
      drafts.push({
        dedupeKey,
        type: "daily.summary",
        title: titleFor("daily.summary", "today"),
        body: parts.join(" · "),
        url: "/",
        tag: dedupeKey,
        scheduledDate: localDateISO,
      });
    }
  }

  return drafts.sort(
    (a, b) =>
      a.scheduledDate.localeCompare(b.scheduledDate) ||
      a.dedupeKey.localeCompare(b.dedupeKey)
  );
}

/** Drop drafts whose dedupe key already has a delivery row. */
export function pickPending(
  drafts: NotificationDraft[],
  deliveredKeys: Set<string>
): NotificationDraft[] {
  return drafts.filter((draft) => !deliveredKeys.has(draft.dedupeKey));
}
