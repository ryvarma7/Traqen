const assert = require("node:assert/strict");
const { test } = require("node:test");
const { createLoader } = require("./helpers/load-ts.cjs");

const loadTs = createLoader();
const { notificationPreferencesSchema, normalizePreferences, DEFAULT_NOTIFICATION_PREFERENCES } =
  loadTs("lib/notifications/preferences.ts");

test("defaults match the spec", () => {
  assert.deepEqual(DEFAULT_NOTIFICATION_PREFERENCES, {
    enabled: true,
    tasks: true,
    job_applications: true,
    hackathons: true,
    track_steps: true,
    lead_days: 0,
    remind_hour: 9,
    timezone: "UTC",
  });
});

test("schema accepts a full valid object", () => {
  const parsed = notificationPreferencesSchema.safeParse({
    enabled: false,
    tasks: true,
    job_applications: false,
    hackathons: true,
    track_steps: false,
    lead_days: 1,
    remind_hour: 23,
    timezone: "Asia/Kolkata",
  });
  assert.equal(parsed.success, true);
});

test("schema rejects out-of-range remind_hour", () => {
  const parsed = notificationPreferencesSchema.safeParse({
    ...DEFAULT_NOTIFICATION_PREFERENCES,
    remind_hour: 24,
  });
  assert.equal(parsed.success, false);
});

test("schema rejects lead_days other than 0 or 1", () => {
  const parsed = notificationPreferencesSchema.safeParse({
    ...DEFAULT_NOTIFICATION_PREFERENCES,
    lead_days: 2,
  });
  assert.equal(parsed.success, false);
});

test("schema rejects an invalid IANA timezone", () => {
  const parsed = notificationPreferencesSchema.safeParse({
    ...DEFAULT_NOTIFICATION_PREFERENCES,
    timezone: "Not/AZone",
  });
  assert.equal(parsed.success, false);
});

test("normalizePreferences(null) returns defaults", () => {
  assert.deepEqual(normalizePreferences(null), DEFAULT_NOTIFICATION_PREFERENCES);
  assert.deepEqual(normalizePreferences(undefined), DEFAULT_NOTIFICATION_PREFERENCES);
});

test("normalizePreferences discards invalid fields and keeps valid ones", () => {
  assert.deepEqual(
    normalizePreferences({ tasks: false, remind_hour: 30, timezone: "Asia/Kolkata" }),
    {
      ...DEFAULT_NOTIFICATION_PREFERENCES,
      tasks: false,
      remind_hour: 9,
      timezone: "Asia/Kolkata",
    }
  );
});

test("normalizePreferences drops an invalid timezone and bad lead_days", () => {
  assert.deepEqual(
    normalizePreferences({ lead_days: 4, timezone: "Not/AZone", enabled: false }),
    { ...DEFAULT_NOTIFICATION_PREFERENCES, enabled: false }
  );
});
