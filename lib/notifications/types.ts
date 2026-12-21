export type NotificationEventType =
  | "task.due"
  | "application.deadline"
  | "application.follow_up"
  | "hackathon.deadline"
  | "hackathon.follow_up"
  | "track.step_due"
  | "daily.summary";

export const MAX_REMINDER_OFFSET_DAYS = 30;

export type NotificationPreferences = {
  enabled: boolean;
  tasks: boolean;
  job_applications: boolean;
  hackathons: boolean;
  track_steps: boolean;
  daily_summary: boolean;
  /** Re-notify on following days while an item stays overdue. */
  overdue_nag: boolean;
  /** Days before the due date to remind on. 0 means on the due date. */
  reminder_offsets: number[];
  remind_hour: number;
  timezone: string;
};

export type NotificationDraft = {
  dedupeKey: string;
  type: NotificationEventType;
  title: string;
  body: string;
  url: string;
  tag: string;
  scheduledDate: string;
};

export type PushPayload = {
  id: string;
  type: NotificationEventType;
  title: string;
  body: string;
  url: string;
  tag: string;
  icon: string;
  badge: string;
};
