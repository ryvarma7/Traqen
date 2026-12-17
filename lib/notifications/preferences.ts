import { z } from "zod";
import type { NotificationPreferences } from "@/lib/notifications/types";

export const DEFAULT_NOTIFICATION_PREFERENCES: NotificationPreferences = {
  enabled: true,
  tasks: true,
  job_applications: true,
  hackathons: true,
  track_steps: true,
  lead_days: 0,
  remind_hour: 9,
  timezone: "UTC",
};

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
  lead_days: z.union([z.literal(0), z.literal(1)]),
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
  ] as const) {
    const value = row[key];
    if (typeof value === "boolean") result[key] = value;
  }
  if (row.lead_days === 0 || row.lead_days === 1) result.lead_days = row.lead_days;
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
