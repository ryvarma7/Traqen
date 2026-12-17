export type NotificationEventType =
  | "task.due"
  | "application.deadline"
  | "application.follow_up"
  | "hackathon.deadline"
  | "hackathon.follow_up"
  | "track.step_due";

export type NotificationPreferences = {
  enabled: boolean;
  tasks: boolean;
  job_applications: boolean;
  hackathons: boolean;
  track_steps: boolean;
  lead_days: 0 | 1;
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
