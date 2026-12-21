import { z } from "zod";
import {
  MAX_REMINDER_OFFSET_DAYS,
  type NotificationPreferences,
} from "@/lib/notifications/types";

export const DEFAULT_NOTIFICATION_PREFERENCES: NotificationPreferences = {
  enabled: true,
  tasks: true,
  job_applications: true,
  hackathons: true,
  track_steps: true,
  daily_summary: true,
  overdue_nag: true,
  reminder_offsets: [0],
  remind_hour: 9,
  timezone: "UTC",
};

const reminderOffsetSchema = z
  .number()
  .int()
  .min(0)
  .max(MAX_REMINDER_OFFSET_DAYS);

/** An IANA name is valid when Intl accepts it as a timezone. */
export function isValidTimeZone(timeZone: string): boolean {
  if (!timeZone || timeZone.length > 64) return false;
  try {
    new Intl.DateTimeFormat("en-US", { timeZone });
    return true;
  } catch {
    return false;
  }
}

export const notificationPreferencesSchema = z.object({
  enabled: z.boolean(),
  tasks: z.boolean(),
  job_applications: z.boolean(),
  hackathons: z.boolean(),
  track_steps: z.boolean(),
  daily_summary: z.boolean(),
  overdue_nag: z.boolean(),
  reminder_offsets: z
    .array(reminderOffsetSchema)
    .min(1)
    .max(MAX_REMINDER_OFFSET_DAYS + 1)
    .refine((offsets) => new Set(offsets).size === offsets.length, {
      message: "Duplicate reminder offsets",
    }),
  remind_hour: z.number().int().min(0).max(23),
  timezone: z.string().min(1).max(64).refine(isValidTimeZone, "Invalid timezone"),
});

/** Merge a stored row over the defaults, keeping only fields that validate
 *  on their own — one corrupt column never discards the rest of the row. */
export function normalizePreferences(
  row: Partial<NotificationPreferences> | null | undefined
): NotificationPreferences {
  const result: NotificationPreferences = { ...DEFAULT_NOTIFICATION_PREFERENCES };
  if (!row) return result;

  for (const key of [
    "enabled",
    "tasks",
    "job_applications",
    "hackathons",
    "track_steps",
    "daily_summary",
    "overdue_nag",
  ] as const) {
    const value = row[key];
    if (typeof value === "boolean") result[key] = value;
  }
  if (Array.isArray(row.reminder_offsets)) {
    const valid = [
      ...new Set(
        row.reminder_offsets.filter(
          (value): value is number => reminderOffsetSchema.safeParse(value).success
        )
      ),
    ].sort((a, b) => a - b);
    if (valid.length > 0) result.reminder_offsets = valid;
  } else if (typeof (row as { lead_days?: unknown }).lead_days === "number") {
    // Rows written before reminder_offsets existed: 0 meant due date, 1 meant
    // one day before (kept alongside the due-date reminder).
    const legacy = (row as { lead_days: number }).lead_days;
    if (legacy === 1) result.reminder_offsets = [0, 1];
    else if (legacy === 0) result.reminder_offsets = [0];
  }
  if (
    typeof row.remind_hour === "number" &&
    Number.isInteger(row.remind_hour) &&
    row.remind_hour >= 0 &&
    row.remind_hour <= 23
  ) {
    result.remind_hour = row.remind_hour;
  }
  if (typeof row.timezone === "string" && isValidTimeZone(row.timezone)) {
    result.timezone = row.timezone;
  }
  return result;
}
