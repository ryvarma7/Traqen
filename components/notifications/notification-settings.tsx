"use client";

import * as React from "react";
import { Bell } from "lucide-react";
import { toast } from "sonner";
import { ModalShell } from "@/components/shared/modal-shell";
import { Spinner } from "@/components/shared/spinner";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/select";
import { haptics } from "@/lib/haptics";
import { useIsMobile } from "@/lib/hooks";
import { cn } from "@/lib/utils";
import {
  DEFAULT_NOTIFICATION_PREFERENCES,
  normalizePreferences,
} from "@/lib/notifications/preferences";
import {
  disablePush,
  enablePush,
  fetchPreferences,
  getPushState,
  pushSupport,
  pushUiStatus,
  savePreferences,
  sendTestNotification,
  syncSubscription,
} from "@/lib/notifications/client";
import type { NotificationPreferences } from "@/lib/notifications/types";

const NOTIFICATION_CATEGORIES = [
  { key: "tasks", label: "Tasks due" },
  { key: "job_applications", label: "Application deadlines & follow-ups" },
  { key: "hackathons", label: "Hackathon deadlines & follow-ups" },
  { key: "track_steps", label: "Learning step due dates" },
  { key: "daily_summary", label: "Daily summary" },
] as const;

const REMINDER_OFFSET_OPTIONS = [
  { value: 0, label: "On due date" },
  { value: 1, label: "1 day before" },
  { value: 2, label: "2 days before" },
  { value: 3, label: "3 days before" },
  { value: 7, label: "7 days before" },
  { value: 14, label: "14 days before" },
  { value: 30, label: "30 days before" },
] as const;

const REMIND_HOUR_OPTIONS = Array.from({ length: 24 }, (_, hour) => ({
  value: hour,
  label: formatHour(hour),
}));

function formatHour(hour: number): string {
  if (hour === 0) return "12:00 AM";
  if (hour === 12) return "12:00 PM";
  return hour < 12 ? `${hour}:00 AM` : `${hour - 12}:00 PM`;
}

function localTimeZone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
  } catch {
    return "UTC";
  }
}

function Toggle({
  checked,
  disabled,
  label,
  onChange,
}: {
  checked: boolean;
  disabled?: boolean;
  label: string;
  onChange: (next: boolean) => void;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={() => {
        if (disabled) return;
        haptics.toggle(!checked);
        onChange(!checked);
      }}
      className={cn(
        "focus-ring relative inline-flex h-11 w-12 shrink-0 items-center justify-center rounded-full",
        disabled && "cursor-not-allowed opacity-40"
      )}
    >
      <span
        className={cn(
          "relative inline-flex h-6 w-11 items-center rounded-full transition-colors duration-150",
          checked ? "bg-white" : "bg-white/15"
        )}
      >
        <span
          className={cn(
            "inline-block h-4 w-4 rounded-full transition-transform duration-150",
            checked ? "translate-x-6 bg-black" : "translate-x-1 bg-white/80"
          )}
        />
      </span>
    </button>
  );
}

export function NotificationSettings({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const isMobile = useIsMobile();
  const [loading, setLoading] = React.useState(true);
  const [supported, setSupported] = React.useState(true);
  const [prefs, setPrefs] = React.useState<NotificationPreferences>(
    DEFAULT_NOTIFICATION_PREFERENCES
  );
  const [permission, setPermission] = React.useState<
    NotificationPermission | "unsupported"
  >("default");
  const [subscribed, setSubscribed] = React.useState(false);
  const [busy, setBusy] = React.useState(false);
  const [testing, setTesting] = React.useState(false);
  const saveTimer = React.useRef<number | null>(null);
  const prefsRef = React.useRef(prefs);
  prefsRef.current = prefs;

  const { active, blocked } = pushUiStatus(permission, subscribed, prefs.enabled);

  React.useEffect(() => {
    if (!open) return;
    let cancelled = false;
    setLoading(true);
    setSupported(pushSupport() === "ready");
    Promise.all([getPushState(), fetchPreferences().catch(() => null)])
      .then(([state, loaded]) => {
        if (cancelled) return;
        setPermission(state.permission);
        setSubscribed(state.subscribed);
        if (state.subscribed) void syncSubscription();
        if (loaded) {
          const normalized = normalizePreferences(loaded);
          setPrefs({ ...normalized, timezone: localTimeZone() });
        }
        setLoading(false);
      })
      .catch(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [open]);

  React.useEffect(() => {
    return () => {
      if (saveTimer.current !== null) window.clearTimeout(saveTimer.current);
    };
  }, []);

  const flushSave = React.useCallback(async (next: NotificationPreferences) => {
    const payload = { ...next, timezone: localTimeZone() };
    const result = await savePreferences(payload);
    if (result.error) {
      toast.error(result.error);
      haptics.error();
    }
  }, []);

  const queueSave = React.useCallback(
    (next: NotificationPreferences) => {
      setPrefs(next);
      if (saveTimer.current !== null) window.clearTimeout(saveTimer.current);
      saveTimer.current = window.setTimeout(() => {
        saveTimer.current = null;
        void flushSave(prefsRef.current);
      }, 400);
    },
    [flushSave]
  );

  const handleMasterToggle = async () => {
    if (busy || loading) return;
    if (saveTimer.current !== null) {
      window.clearTimeout(saveTimer.current);
      saveTimer.current = null;
    }
    setBusy(true);
    try {
      if (active) {
        const result = await disablePush();
        if (result.error) {
          toast.error(result.error);
          return;
        }
        setSubscribed(false);
        const next = { ...prefsRef.current, enabled: false, timezone: localTimeZone() };
        setPrefs(next);
        await flushSave(next);
      } else {
        const result = await enablePush();
        if (result.error) {
          toast.error(result.error);
          haptics.error();
          const state = await getPushState();
          setPermission(state.permission);
          setSubscribed(state.subscribed);
          return;
        }
        const state = await getPushState();
        setPermission(state.permission);
        setSubscribed(state.subscribed);
        const next = { ...prefsRef.current, enabled: true, timezone: localTimeZone() };
        setPrefs(next);
        await flushSave(next);
        haptics.success();
      }
    } finally {
      setBusy(false);
    }
  };

  const handleTest = async () => {
    if (testing) return;
    setTesting(true);
    try {
      if (saveTimer.current !== null) {
        window.clearTimeout(saveTimer.current);
        saveTimer.current = null;
        await flushSave(prefsRef.current);
      }
      const result = await sendTestNotification();
      if (result.error) {
        toast.error(result.error);
        haptics.error();
      } else {
        toast.success("Test notification sent");
      }
    } finally {
      setTesting(false);
    }
  };

  return (
    <ModalShell open={open} onClose={onClose} variant={isMobile ? "sheet" : "centered"}>
      <div className="flex max-h-[85dvh] flex-col">
        <div className="flex items-center gap-2.5 border-b border-white/10 px-5 py-4">
          <Bell className="h-4 w-4 text-muted-foreground" strokeWidth={1.75} />
          <h2 className="text-base font-semibold text-foreground">Notifications</h2>
        </div>

        {loading ? (
          <div className="flex items-center justify-center py-12">
            <Spinner className="h-5 w-5" />
          </div>
        ) : !supported ? (
          <p className="px-5 py-6 text-sm text-muted-foreground">
            This browser does not support push notifications.
          </p>
        ) : (
          <div className="min-h-0 flex-1 overflow-y-auto">
            <div className="flex min-h-[44px] items-center justify-between gap-4 px-5 py-3">
              <div className="min-w-0">
                <div className="text-sm font-medium text-foreground">Push notifications</div>
                <p className="text-xs text-muted-foreground">
                  {active
                    ? "Enabled on this device."
                    : blocked
                      ? "Blocked in this browser. Allow notifications in browser or Android app settings, then try again."
                      : "Turn on to receive deadline reminders on this device."}
                </p>
              </div>
              <div className="flex items-center gap-2">
                {busy && <Spinner />}
                <Toggle
                  checked={active}
                  disabled={busy}
                  label="Push notifications"
                  onChange={() => void handleMasterToggle()}
                />
              </div>
            </div>

            {active && (
              <div className="px-5 pb-3">
                <Button
                  type="button"
                  variant="outline"
                  size="md"
                  className="w-full"
                  disabled={testing}
                  onClick={() => void handleTest()}
                >
                  {testing ? <Spinner /> : null}
                  Send test notification
                </Button>
              </div>
            )}

            <div className="border-t border-white/10">
              <div className="px-5 pb-1 pt-3 text-xs font-medium uppercase tracking-wide text-muted-foreground">
                Categories
              </div>
              {NOTIFICATION_CATEGORIES.map((category) => (
                <div
                  key={category.key}
                  className={cn(
                    "flex min-h-[44px] items-center justify-between gap-4 px-5 py-2",
                    !active && "opacity-50"
                  )}
                >
                  <span className="text-sm text-foreground">{category.label}</span>
                  <Toggle
                    checked={prefs[category.key]}
                    disabled={!active}
                    label={category.label}
                    onChange={(next) =>
                      queueSave({ ...prefsRef.current, [category.key]: next })
                    }
                  />
                </div>
              ))}
            </div>

            <div className="border-t border-white/10">
              <div className="px-5 pb-1 pt-3 text-xs font-medium uppercase tracking-wide text-muted-foreground">
                Timing
              </div>
              <label className="flex min-h-[44px] items-center justify-between gap-4 px-5 py-2">
                <span className="text-sm text-foreground">Remind me at</span>
                <Select
                  className={cn(
                    "w-36",
                    !active && "opacity-50"
                  )}
                  disabled={!active}
                  aria-label="Remind me at"
                  value={String(prefs.remind_hour)}
                  onChange={(event) =>
                    queueSave({ ...prefsRef.current, remind_hour: Number(event.target.value) })
                  }
                >
                  {REMIND_HOUR_OPTIONS.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </Select>
              </label>
              <div
                className={cn(
                  "flex min-h-[44px] items-center justify-between gap-4 px-5 py-2",
                  !active && "opacity-50"
                )}
              >
                <div className="min-w-0">
                  <div className="text-sm text-foreground">Repeat overdue reminders daily</div>
                  <p className="text-xs text-muted-foreground">
                    Keep nudging at your reminder time while an item stays overdue.
                  </p>
                </div>
                <Toggle
                  checked={prefs.overdue_nag}
                  disabled={!active}
                  label="Repeat overdue reminders daily"
                  onChange={(next) =>
                    queueSave({ ...prefsRef.current, overdue_nag: next })
                  }
                />
              </div>
              <div className="px-5 pb-3 pt-2">
                <div className="pb-2 text-sm text-foreground">Remind before due</div>
                <div
                  role="group"
                  aria-label="Remind before due"
                  className="flex flex-wrap gap-2"
                >
                  {REMINDER_OFFSET_OPTIONS.map((option) => {
                    const checked = prefs.reminder_offsets.includes(option.value);
                    const lastOne =
                      active && checked && prefs.reminder_offsets.length === 1;
                    return (
                      <button
                        key={option.value}
                        type="button"
                        role="checkbox"
                        aria-checked={checked}
                        disabled={!active || lastOne}
                        onClick={() => {
                          if (!active || lastOne) return;
                          haptics.toggle(!checked);
                          const nextOffsets = checked
                            ? prefsRef.current.reminder_offsets.filter(
                                (value) => value !== option.value
                              )
                            : [...prefsRef.current.reminder_offsets, option.value].sort(
                                (a, b) => a - b
                              );
                          queueSave({
                            ...prefsRef.current,
                            reminder_offsets: nextOffsets,
                          });
                        }}
                        className={cn(
                          "focus-ring min-h-11 rounded-field border px-3 text-xs font-medium transition-colors",
                          checked
                            ? "border-white/40 bg-white text-black"
                            : "border-white/10 bg-white/5 text-muted-foreground hover:text-foreground",
                          (!active || lastOne) && "cursor-not-allowed opacity-50"
                        )}
                      >
                        {option.label}
                      </button>
                    );
                  })}
                </div>
                <p className="mt-2 text-2xs text-muted-foreground">
                  Pick one or more. Each chosen day sends a reminder at your
                  reminder time.
                </p>
              </div>
            </div>
          </div>
        )}
      </div>
    </ModalShell>
  );
}
