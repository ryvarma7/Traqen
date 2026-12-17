import { addDaysISO } from "@/lib/dates";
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

function duePhase(localDateISO: string, dueDate: string): "today" | "tomorrow" | "overdue" {
  if (localDateISO > dueDate) return "overdue";
  return localDateISO < dueDate ? "tomorrow" : "today";
}

/** Titles per event type. `task.due` says "due"; the other events append the
 *  phase to the noun phrase ("Application deadline tomorrow"). */
function titleFor(type: NotificationEventType, phase: "today" | "tomorrow" | "overdue"): string {
  switch (type) {
    case "task.due":
      return phase === "overdue" ? "Task overdue" : `Task due ${phase}`;
    case "application.deadline":
      return `Application deadline ${phase}`;
    case "application.follow_up":
      return `Follow up on application ${phase}`;
    case "hackathon.deadline":
      return `Hackathon deadline ${phase}`;
    case "hackathon.follow_up":
      return `Follow up on hackathon ${phase}`;
    case "track.step_due":
      return `Learning step due ${phase}`;
  }
}

/** Every notification whose scheduled local date has arrived for this user,
 *  sorted by scheduled date then dedupe key. Pure: reads only `input.now`. */
export function collectDueNotifications(input: ScheduleInput): NotificationDraft[] {
  const { prefs, now } = input;
  if (!prefs.enabled) return [];

  const { dateISO: localDateISO, hour: localHour } = localParts(now, prefs.timezone);

  const drafts: NotificationDraft[] = [];

  const consider = (
    category: keyof NotificationPreferences,
    type: NotificationEventType,
    entityId: string,
    dueDate: string | null,
    body: string,
    url: string
  ) => {
    if (!prefs[category] || !dueDate) return;
    const scheduledDate = addDaysISO(dueDate, -prefs.lead_days);
    const sameDayReady = localDateISO === scheduledDate && localHour >= prefs.remind_hour;
    const catchUp = localDateISO > scheduledDate;
    if (!sameDayReady && !catchUp) return;

    const phase = duePhase(localDateISO, dueDate);
    const dedupeKey = `${type}:${entityId}:${dueDate}`;
    drafts.push({
      dedupeKey,
      type,
      title: titleFor(type, phase),
      body,
      url,
      tag: dedupeKey,
      scheduledDate,
    });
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
