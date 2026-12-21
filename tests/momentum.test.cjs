const assert = require("node:assert/strict");
const { test } = require("node:test");
const { createLoader } = require("./helpers/load-ts.cjs");

const loadTs = createLoader();
const {
  buildHeatmap,
  collectActivityDates,
  consistency,
  currentStreak,
  heatLevel,
  localDateFromTimestamp,
  momentumSummary,
  startOfWeekMonday,
  weeklyGoalProgress,
} = loadTs("lib/momentum.ts");

// 2026-10-21 is a Wednesday; its Monday–Sunday week is 2026-10-19..2026-10-25.
const TODAY = "2026-10-21";

test("startOfWeekMonday snaps every day of a week to its Monday", () => {
  assert.equal(startOfWeekMonday("2026-10-19"), "2026-10-19"); // Mon
  assert.equal(startOfWeekMonday("2026-10-21"), "2026-10-19"); // Wed
  assert.equal(startOfWeekMonday("2026-10-25"), "2026-10-19"); // Sun
  assert.equal(startOfWeekMonday("2026-10-26"), "2026-10-26"); // next Mon
  assert.equal(startOfWeekMonday("2026-11-01"), "2026-10-26"); // next Sun
});

test("heatLevel uses 0 / 1 / 2-3 / 4-6 / 7+ thresholds", () => {
  assert.equal(heatLevel(0), 0);
  assert.equal(heatLevel(-2), 0);
  assert.equal(heatLevel(1), 1);
  assert.equal(heatLevel(2), 2);
  assert.equal(heatLevel(3), 2);
  assert.equal(heatLevel(4), 3);
  assert.equal(heatLevel(6), 3);
  assert.equal(heatLevel(7), 4);
  assert.equal(heatLevel(50), 4);
});

test("buildHeatmap returns 12 Monday-aligned columns of 7 days ending in today's week", () => {
  const weeks = buildHeatmap({}, TODAY, 12);
  assert.equal(weeks.length, 12);
  for (const week of weeks) assert.equal(week.length, 7);

  assert.equal(weeks[0][0].dateISO, "2026-08-03"); // Monday
  assert.equal(weeks[11][0].dateISO, "2026-10-19"); // current Monday
  assert.equal(weeks[11][6].dateISO, "2026-10-25"); // current Sunday
  assert.equal(weeks.flat().every((c) => c.level === 0 && c.count === 0), true);

  // Column-major: index 0 is Monday, 6 is Sunday.
  assert.equal(weeks[11][2].dateISO, TODAY);
});

test("buildHeatmap maps counts to levels and accepts a raw date list", () => {
  const fromMap = buildHeatmap({ "2026-10-21": 1, "2026-10-20": 3, "2026-10-19": 7 }, TODAY, 12);
  const current = fromMap[11];
  assert.deepEqual(
    current.slice(0, 4).map((c) => [c.dateISO, c.count, c.level]),
    [
      ["2026-10-19", 7, 4],
      ["2026-10-20", 3, 2],
      ["2026-10-21", 1, 1],
      ["2026-10-22", 0, 0],
    ]
  );

  // Repeated dates in an array accumulate into one cell.
  const fromList = buildHeatmap(["2026-10-21", "2026-10-21", "2026-10-21", "2026-10-21"], TODAY, 1);
  assert.equal(fromList.length, 1);
  assert.equal(fromList[0][2].count, 4);
  assert.equal(fromList[0][2].level, 3);
});

test("buildHeatmap ignores dates outside the window and clamps weeks to at least 1", () => {
  const weeks = buildHeatmap({ "2026-08-02": 5, "2026-08-03": 2 }, TODAY, 12);
  assert.equal(weeks[0][0].dateISO, "2026-08-03");
  assert.equal(weeks[0][0].count, 2);
  assert.equal(weeks.flat().some((c) => c.dateISO === "2026-08-02"), false);

  const tiny = buildHeatmap({}, TODAY, 0);
  assert.equal(tiny.length, 1);
  assert.equal(tiny[0][0].dateISO, "2026-10-19");
});

test("weeklyGoalProgress counts applications inside the Monday–Sunday week only", () => {
  const applied = [
    "2026-10-18", // previous Sunday — excluded
    "2026-10-19", // Monday — included
    "2026-10-21", // Wednesday — included
    "2026-10-25", // Sunday — included
    "2026-10-26", // next Monday — excluded
  ];
  const p = weeklyGoalProgress(applied, TODAY, 5);
  assert.equal(p.count, 3);
  assert.equal(p.goal, 5);
  assert.equal(p.percent, 60);
  assert.equal(p.weekStart, "2026-10-19");
  assert.equal(p.weekEnd, "2026-10-25");
  assert.equal(p.met, false);

  // Sunday belongs to the week that started the previous Monday.
  const sunday = weeklyGoalProgress(applied, "2026-10-25", 3);
  assert.equal(sunday.count, 3);
  assert.equal(sunday.percent, 100);
  assert.equal(sunday.met, true);

  // Monday starts a fresh week.
  const monday = weeklyGoalProgress(applied, "2026-10-26", 3);
  assert.equal(monday.count, 1);
  assert.equal(monday.weekStart, "2026-10-26");
  assert.equal(monday.weekEnd, "2026-11-01");
});

test("weeklyGoalProgress clamps percent at 100 and handles a zero goal", () => {
  const over = weeklyGoalProgress(["2026-10-20", "2026-10-21"], TODAY, 1);
  assert.equal(over.count, 2);
  assert.equal(over.percent, 100);
  assert.equal(over.met, true);

  const noGoal = weeklyGoalProgress(["2026-10-20"], TODAY, 0);
  assert.equal(noGoal.percent, 0);
  assert.equal(noGoal.met, false);
  assert.equal(noGoal.goal, 0);
});

test("consistency counts active days in the trailing window without streak resets", () => {
  const activity = {
    "2026-09-21": 1, // day before the 30-day window — excluded
    "2026-09-22": 1, // first day of window — included
    "2026-10-05": 2,
    "2026-10-21": 3, // today — included
    "2026-10-22": 1, // future — excluded
  };
  const c = consistency(activity, TODAY, 30);
  assert.equal(c.totalDays, 30);
  assert.equal(c.activeDays, 3);
  assert.equal(c.percent, 10);

  const zero = consistency({}, TODAY, 30);
  assert.deepEqual(zero, { activeDays: 0, totalDays: 30, percent: 0 });

  assert.deepEqual(consistency(activity, TODAY, 0), {
    activeDays: 0,
    totalDays: 0,
    percent: 0,
  });
});

test("currentStreak tolerates an open today and breaks on a missed day", () => {
  assert.equal(currentStreak({}, TODAY), 0);
  assert.equal(
    currentStreak({ "2026-10-21": 1, "2026-10-20": 1, "2026-10-18": 1 }, TODAY),
    2
  );
  // Today still empty, but yesterday and the day before are active.
  assert.equal(
    currentStreak({ "2026-10-20": 1, "2026-10-19": 1 }, TODAY),
    2
  );
});

test("localDateFromTimestamp converts timestamptz to a local date and rejects junk", () => {
  assert.equal(localDateFromTimestamp("2026-10-21T23:30:00"), "2026-10-21");
  assert.equal(localDateFromTimestamp("2026-10-21T00:00:00"), "2026-10-21");
  assert.equal(localDateFromTimestamp(null), null);
  assert.equal(localDateFromTimestamp(undefined), null);
  assert.equal(localDateFromTimestamp("not-a-date"), null);

  // An ISO instant with an explicit offset is converted through the local zone,
  // never through the UTC date directly.
  const iso = "2026-10-21T12:00:00.000Z";
  const local = new Date(iso);
  const expected = `${local.getFullYear()}-${String(local.getMonth() + 1).padStart(2, "0")}-${String(local.getDate()).padStart(2, "0")}`;
  assert.equal(localDateFromTimestamp(iso), expected);
});

test("collectActivityDates counts completions and submitted applications only", () => {
  const counts = collectActivityDates({
    tasks: [
      { status: "Done", updated_at: "2026-10-21T10:00:00" },
      { status: "Done", updated_at: "2026-10-21T11:00:00" },
      { status: "To do", updated_at: "2026-10-21T12:00:00" },
      { status: "Done", updated_at: null },
    ],
    trackItems: [
      { status: "Done", updated_at: "2026-10-20T09:00:00" },
      { status: "In progress", updated_at: "2026-10-20T09:00:00" },
    ],
    jobs: [
      { status: "Applied", applied_date: "2026-10-19", updated_at: "2026-10-21T08:00:00" },
      { status: "Offer", applied_date: "2026-10-19", updated_at: "2026-10-21T08:00:00" },
      { status: "Saved", applied_date: "2026-10-19", updated_at: "2026-10-19T08:00:00" },
      { status: "Withdrawn", applied_date: "2026-10-19", updated_at: "2026-10-19T08:00:00" },
      // Missing applied_date falls back to the local updated_at date.
      { status: "Interview", applied_date: null, updated_at: "2026-10-18T15:00:00" },
    ],
    hackathons: [
      { status: "Applied", applied_date: "2026-10-17", updated_at: null },
      { status: "Winner", applied_date: "2026-10-17", updated_at: null },
      { status: "Saved", applied_date: "2026-10-17", updated_at: "2026-10-17T08:00:00" },
      { status: "Not selected", applied_date: null, updated_at: "2026-10-16T08:00:00" },
    ],
  });

  assert.deepEqual(counts, {
    "2026-10-21": 2, // two done tasks
    "2026-10-20": 1, // one done track step
    "2026-10-19": 2, // Applied + Offer
    "2026-10-18": 1, // Interview fallback
    "2026-10-17": 2, // Applied + Winner
    "2026-10-16": 1, // Not selected fallback
  });
});

test("collectActivityDates tolerates missing row groups", () => {
  assert.deepEqual(collectActivityDates({}), {});
  assert.deepEqual(collectActivityDates({ tasks: [] }), {});
});

test("momentumSummary bundles heatmap, goal and consistency for the hub", () => {
  const activityByDate = {
    "2026-10-21": 2,
    "2026-10-20": 1,
    "2026-10-19": 1,
  };
  const summary = momentumSummary(
    {
      activityByDate,
      appliedDates: ["2026-10-19", "2026-10-21", "2026-10-18"],
      weeklyGoal: 4,
      weeks: 12,
      days: 30,
    },
    TODAY
  );

  assert.equal(summary.heatmap.length, 12);
  assert.equal(summary.weeklyGoal.count, 2);
  assert.equal(summary.weeklyGoal.goal, 4);
  assert.equal(summary.weeklyGoal.percent, 50);
  assert.equal(summary.consistency.activeDays, 3);
  assert.equal(summary.consistency.totalDays, 30);
  assert.equal(summary.consistency.percent, 10);
  assert.equal(summary.currentStreak, 3);
});
