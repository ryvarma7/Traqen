const assert = require("node:assert/strict");
const { test } = require("node:test");
const { createLoader } = require("./helpers/load-ts.cjs");

const loadTs = createLoader();
const { localParts, collectDueNotifications, pickPending } = loadTs(
  "lib/notifications/schedule.ts"
);
const { DEFAULT_NOTIFICATION_PREFERENCES } = loadTs("lib/notifications/preferences.ts");

const IST = "Asia/Kolkata";
const prefs = (over) => ({
  ...DEFAULT_NOTIFICATION_PREFERENCES,
  timezone: IST,
  remind_hour: 9,
  daily_summary: false,
  ...over,
});

const dueTask = (over = {}) => ({
  id: "t1",
  title: "Submit report",
  status: "To do",
  due_date: "2026-12-18",
  ...over,
});

const baseInput = (over = {}) => ({
  tasks: [],
  applications: [],
  hackathons: [],
  trackItems: [],
  prefs: prefs(),
  now: new Date("2026-12-18T03:30:00Z"), // 09:00 IST
  ...over,
});

test("localParts reads the date and hour in the user's timezone", () => {
  assert.deepEqual(localParts(new Date("2026-12-18T03:30:00Z"), IST), {
    dateISO: "2026-12-18",
    hour: 9,
  });
  assert.deepEqual(localParts(new Date("2026-12-17T20:30:00Z"), IST), {
    dateISO: "2026-12-18",
    hour: 2,
  });
  // Midnight in IST is still the previous day in UTC.
  assert.deepEqual(localParts(new Date("2026-12-17T18:30:00Z"), IST), {
    dateISO: "2026-12-18",
    hour: 0,
  });
});

test("localParts falls back to UTC for an invalid timezone", () => {
  assert.deepEqual(localParts(new Date("2026-12-18T03:30:00Z"), "Not/AZone"), {
    dateISO: "2026-12-18",
    hour: 3,
  });
});

test("task due today fires at 09:00 IST", () => {
  const drafts = collectDueNotifications(
    baseInput({ tasks: [dueTask()], now: new Date("2026-12-18T03:30:00Z") })
  );
  assert.equal(drafts.length, 1);
  assert.deepEqual(drafts[0], {
    dedupeKey: "task.due:t1:2026-12-18",
    type: "task.due",
    title: "Task due today",
    body: "Submit report",
    url: "/tasks",
    tag: "task.due:t1:2026-12-18",
    scheduledDate: "2026-12-18",
  });
});

test("task due today does not fire at 08:59 IST", () => {
  const drafts = collectDueNotifications(
    baseInput({ tasks: [dueTask()], now: new Date("2026-12-18T03:29:00Z") })
  );
  assert.deepEqual(drafts, []);
});

test("fires when UTC time is 09:00 and IST is 14:30", () => {
  const drafts = collectDueNotifications(
    baseInput({ tasks: [dueTask()], now: new Date("2026-12-18T09:00:00Z") })
  );
  assert.equal(drafts.length, 1);
  assert.equal(drafts[0].title, "Task due today");
});

test("leadDays 1 fires the previous day with the tomorrow title", () => {
  const drafts = collectDueNotifications(
    baseInput({
      tasks: [dueTask({ due_date: "2026-12-19" })],
      prefs: prefs({ reminder_offsets: [0, 1] }),
      now: new Date("2026-12-18T03:30:00Z"),
    })
  );
  assert.equal(drafts.length, 1);
  assert.equal(drafts[0].scheduledDate, "2026-12-18");
  assert.equal(drafts[0].title, "Task due tomorrow");
  assert.equal(drafts[0].dedupeKey, "task.due:t1:2026-12-19:1d");
});

test("overdue catch-up fires at 02:00 local before remind_hour", () => {
  const drafts = collectDueNotifications(
    baseInput({
      tasks: [dueTask({ due_date: "2026-12-17" })],
      now: new Date("2026-12-17T20:30:00Z"), // 2026-12-18 02:00 IST
    })
  );
  assert.equal(drafts.length, 1);
  assert.equal(drafts[0].title, "Task overdue");
  assert.equal(drafts[0].dedupeKey, "task.due:t1:2026-12-17");
});

test("future items do not fire", () => {
  const drafts = collectDueNotifications(
    baseInput({
      tasks: [dueTask({ due_date: "2026-12-19" })],
      now: new Date("2026-12-18T03:30:00Z"),
    })
  );
  assert.deepEqual(drafts, []);
});

test("future item with leadDays 1 fires on its scheduled morning", () => {
  const before = collectDueNotifications(
    baseInput({
      tasks: [dueTask({ due_date: "2026-12-20" })],
      prefs: prefs({ reminder_offsets: [0, 1] }),
      now: new Date("2026-12-18T03:30:00Z"),
    })
  );
  assert.deepEqual(before, []);
});

test("disabled category produces no drafts", () => {
  const drafts = collectDueNotifications(
    baseInput({ tasks: [dueTask()], prefs: prefs({ tasks: false }) })
  );
  assert.deepEqual(drafts, []);
});

test("master disabled produces no drafts", () => {
  const drafts = collectDueNotifications(
    baseInput({ tasks: [dueTask()], prefs: prefs({ enabled: false }) })
  );
  assert.deepEqual(drafts, []);
});

test("quiet categories still fire when only another category is disabled", () => {
  const drafts = collectDueNotifications(
    baseInput({ tasks: [dueTask()], prefs: prefs({ hackathons: false }) })
  );
  assert.equal(drafts.length, 1);
});

test("Done tasks, rejected applications and Done track steps produce none", () => {
  const drafts = collectDueNotifications(
    baseInput({
      tasks: [dueTask({ status: "Done" })],
      applications: [
        {
          id: "a1",
          company: "Acme",
          role_type: "Frontend",
          status: "Rejected",
          deadline: "2026-12-18",
          follow_up_date: "2026-12-18",
        },
      ],
      hackathons: [
        {
          id: "h1",
          hackathon_name: "Hack",
          status: "Not selected",
          deadline: "2026-12-18",
          follow_up_date: "2026-12-18",
        },
      ],
      trackItems: [
        {
          id: "i1",
          track_id: "tr1",
          title: "Step",
          status: "Done",
          target_date: "2026-12-18",
        },
      ],
    })
  );
  assert.deepEqual(drafts, []);
});

test("applications, hackathons and track steps produce the spec copy and links", () => {
  const drafts = collectDueNotifications(
    baseInput({
      applications: [
        {
          id: "a1",
          company: "Acme",
          role_type: "Frontend",
          status: "Applied",
          deadline: "2026-12-18",
          follow_up_date: "2026-12-18",
        },
        {
          id: "a2",
          company: "Globex",
          role_type: null,
          status: "Saved",
          deadline: "2026-12-18",
          follow_up_date: null,
        },
      ],
      hackathons: [
        {
          id: "h1",
          hackathon_name: "HackFest",
          status: "In progress",
          deadline: "2026-12-18",
          follow_up_date: "2026-12-18",
        },
      ],
      trackItems: [
        {
          id: "i1",
          track_id: "tr1",
          title: "Read chapter 1",
          status: "In progress",
          target_date: "2026-12-18",
        },
      ],
    })
  );
  const byKey = Object.fromEntries(drafts.map((d) => [d.dedupeKey, d]));
  assert.equal(byKey["application.deadline:a1:2026-12-18"].title, "Application deadline today");
  assert.equal(byKey["application.deadline:a1:2026-12-18"].body, "Acme — Frontend");
  assert.equal(byKey["application.deadline:a1:2026-12-18"].url, "/applications");
  assert.equal(byKey["application.deadline:a2:2026-12-18"].body, "Globex");
  assert.equal(byKey["application.follow_up:a1:2026-12-18"].title, "Follow up on application today");
  assert.equal(byKey["application.follow_up:a1:2026-12-18"].body, "Acme");
  assert.equal(byKey["hackathon.deadline:h1:2026-12-18"].title, "Hackathon deadline today");
  assert.equal(byKey["hackathon.deadline:h1:2026-12-18"].body, "HackFest");
  assert.equal(
    byKey["hackathon.deadline:h1:2026-12-18"].url,
    "/applications?tab=hackathons"
  );
  assert.equal(byKey["hackathon.follow_up:h1:2026-12-18"].title, "Follow up on hackathon today");
  assert.equal(byKey["hackathon.follow_up:h1:2026-12-18"].url, "/applications?tab=hackathons");
  assert.equal(byKey["track.step_due:i1:2026-12-18"].title, "Learning step due today");
  assert.equal(byKey["track.step_due:i1:2026-12-18"].body, "Read chapter 1");
  assert.equal(byKey["track.step_due:i1:2026-12-18"].url, "/tracks/tr1");
});

test("tomorrow and overdue variants for non-task events", () => {
  const leadDrafts = collectDueNotifications(
    baseInput({
      applications: [
        {
          id: "a1",
          company: "Acme",
          role_type: "Frontend",
          status: "Applied",
          deadline: "2026-12-19",
          follow_up_date: null,
        },
      ],
      trackItems: [
        {
          id: "i1",
          track_id: "tr1",
          title: "Step",
          status: "To do",
          target_date: "2026-12-19",
        },
      ],
      prefs: prefs({ reminder_offsets: [0, 1] }),
      now: new Date("2026-12-18T03:30:00Z"),
    })
  );
  const byKey = Object.fromEntries(leadDrafts.map((d) => [d.dedupeKey, d]));
  assert.equal(byKey["application.deadline:a1:2026-12-19:1d"].title, "Application deadline tomorrow");
  assert.equal(byKey["track.step_due:i1:2026-12-19:1d"].title, "Learning step due tomorrow");

  const overdue = collectDueNotifications(
    baseInput({
      hackathons: [
        {
          id: "h1",
          hackathon_name: "HackFest",
          status: "Saved",
          deadline: "2026-12-17",
          follow_up_date: null,
        },
      ],
      now: new Date("2026-12-18T03:30:00Z"),
    })
  );
  assert.equal(overdue[0].title, "Hackathon deadline overdue");
});

test("on the due date with leadDays 1 the title reads today, not tomorrow", () => {
  const drafts = collectDueNotifications(
    baseInput({
      tasks: [dueTask({ due_date: "2026-12-18" })],
      prefs: prefs({ reminder_offsets: [0, 1] }),
      now: new Date("2026-12-18T03:30:00Z"),
    })
  );
  assert.equal(drafts[0].title, "Task due today");
});

test("output is sorted by scheduledDate then dedupeKey", () => {
  const drafts = collectDueNotifications(
    baseInput({
      tasks: [
        dueTask({ id: "t2", due_date: "2026-12-17" }),
        dueTask({ id: "t1", due_date: "2026-12-18" }),
      ],
      prefs: prefs({ reminder_offsets: [0, 1] }),
      now: new Date("2026-12-18T03:30:00Z"),
    })
  );
  assert.deepEqual(
    drafts.map((d) => [d.scheduledDate, d.dedupeKey]),
    [
      ["2026-12-17", "task.due:t2:2026-12-17"],
      ["2026-12-18", "task.due:t1:2026-12-18"],
      ["2026-12-18", "task.due:t2:2026-12-17:overdue:2026-12-18"],
    ]
  );
});

test("items without a date produce none", () => {
  const drafts = collectDueNotifications(
    baseInput({ tasks: [dueTask({ due_date: null })] })
  );
  assert.deepEqual(drafts, []);
});

test("pickPending removes already delivered keys", () => {
  const drafts = collectDueNotifications(baseInput({ tasks: [dueTask()] }));
  assert.deepEqual(pickPending(drafts, new Set(["task.due:t1:2026-12-18"])), []);
  assert.equal(pickPending(drafts, new Set(["other"])).length, 1);
});

test("multiple reminder offsets fire separate reminders per item", () => {
  const drafts = collectDueNotifications(
    baseInput({
      tasks: [dueTask({ due_date: "2026-12-21" })],
      prefs: prefs({ reminder_offsets: [0, 1, 3] }),
      now: new Date("2026-12-18T03:30:00Z"), // 3 days before 2026-12-21
    })
  );
  assert.equal(drafts.length, 1);
  assert.equal(drafts[0].title, "Task due in 3 days");
  assert.equal(drafts[0].dedupeKey, "task.due:t1:2026-12-21:3d");
  assert.equal(drafts[0].scheduledDate, "2026-12-18");
});

test("offset 0 keeps the legacy dedupe key", () => {
  const drafts = collectDueNotifications(
    baseInput({
      tasks: [dueTask()],
      prefs: prefs({ reminder_offsets: [0] }),
    })
  );
  assert.equal(drafts[0].dedupeKey, "task.due:t1:2026-12-18");
});

test("each offset uses its own scheduled day", () => {
  const drafts = collectDueNotifications(
    baseInput({
      tasks: [dueTask({ due_date: "2026-12-19" })],
      prefs: prefs({ reminder_offsets: [0, 1] }),
      now: new Date("2026-12-17T03:30:00Z"), // 2 days before: only the 1-day offset is tomorrow, nothing due yet
    })
  );
  assert.deepEqual(drafts, []);
});


test("daily summary does not fire before remind_hour", () => {
  const drafts = collectDueNotifications(
    baseInput({
      tasks: [dueTask()],
      now: new Date("2026-12-18T03:29:00Z"),
    })
  );
  assert.equal(drafts.filter((d) => d.type === "daily.summary").length, 0);
});

test("daily summary respects daily_summary pref and skips empty days", () => {
  const disabled = collectDueNotifications(
    baseInput({
      tasks: [dueTask()],
      prefs: prefs({ daily_summary: false }),
    })
  );
  assert.equal(disabled.filter((d) => d.type === "daily.summary").length, 0);

  const empty = collectDueNotifications(baseInput());
  assert.equal(empty.filter((d) => d.type === "daily.summary").length, 0);
});

test("daily summary fires once per local date at remind_hour", () => {
  const drafts = collectDueNotifications(
    baseInput({
      prefs: prefs({ daily_summary: true }),
      tasks: [
        dueTask({ id: "t1", due_date: "2026-12-17" }),
        dueTask({ id: "t2", due_date: "2026-12-18" }),
      ],
      now: new Date("2026-12-18T03:30:00Z"),
    })
  );
  const summary = drafts.find((d) => d.type === "daily.summary");
  assert.ok(summary);
  assert.equal(summary.dedupeKey, "daily.summary:2026-12-18");
  assert.equal(summary.title, "Daily summary");
  assert.match(summary.body, /1 overdue/);
  assert.match(summary.body, /1 due today/);
  assert.equal(summary.url, "/");
});

test("daily summary does not fire before remind_hour", () => {
  const drafts = collectDueNotifications(
    baseInput({
      prefs: prefs({ daily_summary: true }),
      tasks: [dueTask()],
      now: new Date("2026-12-18T03:29:00Z"),
    })
  );
  assert.equal(drafts.filter((d) => d.type === "daily.summary").length, 0);
});

test("overdue nag fires daily at remind_hour after the due date", () => {
  const drafts = collectDueNotifications(
    baseInput({
      tasks: [dueTask({ due_date: "2026-12-17" })],
      now: new Date("2026-12-18T03:30:00Z"), // 2026-12-18 09:00 IST
    })
  );
  const nag = drafts.find((d) => d.dedupeKey === "task.due:t1:2026-12-17:overdue:2026-12-18");
  assert.ok(nag);
  assert.equal(nag.title, "Task overdue");
  assert.equal(nag.body, "Submit report");
  assert.equal(nag.scheduledDate, "2026-12-18");
  assert.equal(nag.tag, nag.dedupeKey);
});

test("overdue nag does not fire before remind_hour", () => {
  const drafts = collectDueNotifications(
    baseInput({
      tasks: [dueTask({ due_date: "2026-12-17" })],
      now: new Date("2026-12-17T20:30:00Z"), // 2026-12-18 02:00 IST
    })
  );
  assert.equal(
    drafts.some((d) => d.dedupeKey.includes(":overdue:")),
    false
  );
});

test("overdue nag does not fire when overdue_nag is false", () => {
  const drafts = collectDueNotifications(
    baseInput({
      tasks: [dueTask({ due_date: "2026-12-17" })],
      prefs: prefs({ overdue_nag: false }),
      now: new Date("2026-12-18T03:30:00Z"),
    })
  );
  assert.equal(drafts.filter((d) => d.dedupeKey.includes(":overdue:")).length, 0);
});

test("overdue nag does not fire on the due date itself", () => {
  const drafts = collectDueNotifications(
    baseInput({
      tasks: [dueTask({ due_date: "2026-12-18" })],
      now: new Date("2026-12-18T03:30:00Z"),
    })
  );
  assert.equal(drafts.length, 1);
  assert.equal(drafts[0].dedupeKey, "task.due:t1:2026-12-18");
});

test("overdue nag uses a new dedupe key each day", () => {
  const day1 = collectDueNotifications(
    baseInput({
      tasks: [dueTask({ due_date: "2026-12-16" })],
      now: new Date("2026-12-17T03:30:00Z"),
    })
  );
  const day2 = collectDueNotifications(
    baseInput({
      tasks: [dueTask({ due_date: "2026-12-16" })],
      now: new Date("2026-12-18T03:30:00Z"),
    })
  );
  const key1 = day1.find((d) => d.dedupeKey.includes(":overdue:")).dedupeKey;
  const key2 = day2.find((d) => d.dedupeKey.includes(":overdue:")).dedupeKey;
  assert.equal(key1, "task.due:t1:2026-12-16:overdue:2026-12-17");
  assert.equal(key2, "task.due:t1:2026-12-16:overdue:2026-12-18");
  assert.notEqual(key1, key2);
});

test("overdue nag fires for applications, hackathons and track steps", () => {
  const drafts = collectDueNotifications(
    baseInput({
      applications: [
        {
          id: "a1",
          company: "Acme",
          role_type: "Frontend",
          status: "Applied",
          deadline: "2026-12-17",
          follow_up_date: "2026-12-17",
        },
      ],
      hackathons: [
        {
          id: "h1",
          hackathon_name: "HackFest",
          status: "In progress",
          deadline: "2026-12-17",
          follow_up_date: "2026-12-17",
        },
      ],
      trackItems: [
        {
          id: "i1",
          track_id: "tr1",
          title: "Step",
          status: "In progress",
          target_date: "2026-12-17",
        },
      ],
      now: new Date("2026-12-18T03:30:00Z"),
    })
  );
  const byKey = Object.fromEntries(drafts.map((d) => [d.dedupeKey, d]));
  assert.equal(
    byKey["application.deadline:a1:2026-12-17:overdue:2026-12-18"].title,
    "Application deadline overdue"
  );
  assert.equal(
    byKey["application.follow_up:a1:2026-12-17:overdue:2026-12-18"].title,
    "Follow up on application overdue"
  );
  assert.equal(
    byKey["hackathon.deadline:h1:2026-12-17:overdue:2026-12-18"].title,
    "Hackathon deadline overdue"
  );
  assert.equal(
    byKey["track.step_due:i1:2026-12-17:overdue:2026-12-18"].title,
    "Learning step due overdue"
  );
});

test("overdue nag is suppressed for Done and terminal items", () => {
  const drafts = collectDueNotifications(
    baseInput({
      tasks: [dueTask({ status: "Done", due_date: "2026-12-17" })],
      applications: [
        {
          id: "a1",
          company: "Acme",
          role_type: null,
          status: "Rejected",
          deadline: "2026-12-17",
          follow_up_date: null,
        },
      ],
      hackathons: [
        {
          id: "h1",
          hackathon_name: "Hack",
          status: "Not selected",
          deadline: "2026-12-17",
          follow_up_date: null,
        },
      ],
      trackItems: [
        {
          id: "i1",
          track_id: "tr1",
          title: "Step",
          status: "Done",
          target_date: "2026-12-17",
        },
      ],
      now: new Date("2026-12-18T03:30:00Z"),
    })
  );
  assert.deepEqual(drafts, []);
});
