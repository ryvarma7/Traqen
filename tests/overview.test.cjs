const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { test } = require("node:test");
const { createLoader, root } = require("./helpers/load-ts.cjs");

const loadTs = createLoader();
const {
  OVERVIEW_SECTION_KEYS,
  DEFAULT_OVERVIEW_ORDER,
  sanitizeOverviewOrder,
  parseOverviewPreferences,
} = loadTs("lib/overview.ts");

test("default section keys and order match the hub", () => {
  assert.deepEqual([...OVERVIEW_SECTION_KEYS], [
    "attention",
    "tracks_hero",
    "tasks",
    "applications",
    "tracks",
    "momentum",
    "calendar",
    "notes",
  ]);
  assert.deepEqual([...DEFAULT_OVERVIEW_ORDER], [...OVERVIEW_SECTION_KEYS]);
});

test("sanitizeOverviewOrder returns defaults for missing or corrupt values", () => {
  assert.deepEqual(sanitizeOverviewOrder(undefined), [...DEFAULT_OVERVIEW_ORDER]);
  assert.deepEqual(sanitizeOverviewOrder(null), [...DEFAULT_OVERVIEW_ORDER]);
  assert.deepEqual(sanitizeOverviewOrder("notes"), [...DEFAULT_OVERVIEW_ORDER]);
  assert.deepEqual(sanitizeOverviewOrder(42), [...DEFAULT_OVERVIEW_ORDER]);
  assert.deepEqual(sanitizeOverviewOrder({}), [...DEFAULT_OVERVIEW_ORDER]);
});

test("sanitizeOverviewOrder preserves order, drops unknown keys and dedupes", () => {
  const order = sanitizeOverviewOrder([
    "notes",
    "calendar",
    "notes",
    "bogus",
    42,
    "tasks",
    "attention",
  ]);
  assert.deepEqual(order, [
    "notes",
    "calendar",
    "tasks",
    "attention",
    // Missing keys appended in default order.
    "tracks_hero",
    "applications",
    "tracks",
    "momentum",
  ]);
});

test("sanitizeOverviewOrder appends sections missing from an older saved list", () => {
  assert.deepEqual(sanitizeOverviewOrder(["notes", "momentum"]), [
    "notes",
    "momentum",
    "attention",
    "tracks_hero",
    "tasks",
    "applications",
    "tracks",
    "calendar",
  ]);
});

test("parseOverviewPreferences tolerates corrupted preferences", () => {
  const fallback = { hidden: [], order: [...DEFAULT_OVERVIEW_ORDER], half: ["tasks", "applications"] };
  assert.deepEqual(parseOverviewPreferences(undefined), fallback);
  assert.deepEqual(parseOverviewPreferences(null), fallback);
  assert.deepEqual(parseOverviewPreferences("nope"), fallback);
  assert.deepEqual(parseOverviewPreferences([]), fallback);
  assert.deepEqual(parseOverviewPreferences({ overview_order: "notes", overview_hidden: 5 }), fallback);
});

test("parseOverviewPreferences filters hidden keys and normalizes order", () => {
  const parsed = parseOverviewPreferences({
    name_set: true,
    weekly_goal: 4,
    overview_hidden: ["tasks", "bogus", "tasks", "calendar", 7],
    overview_order: ["notes", "tasks", "notes", "unknown"],
  });
  assert.deepEqual(parsed, {
    hidden: ["tasks", "calendar"],
    order: [
      "notes",
      "tasks",
      "attention",
      "tracks_hero",
      "applications",
      "tracks",
      "momentum",
      "calendar",
    ],
    half: ["tasks", "applications"],
  });
});

test("overview server action validates, scopes to the user and preserves sibling preferences", () => {
  const source = fs.readFileSync(path.join(root, "lib/actions/overview.ts"), "utf8");
  assert.match(source, /"use server"/);
  assert.match(source, /getVerifiedUser\(supabase\)/);
  assert.match(source, /\.from\("profiles"\)/);
  assert.match(source, /\.eq\("id", user\.id\)/);
  assert.match(source, /revalidatePath\("\/"\)/);
  assert.match(source, /overview_hidden/);
  assert.match(source, /overview_order/);
  assert.match(source, /\.\.\.current/);
});

test("sanitizeOverviewHalf defaults to the tasks/applications pair", () => {
  const { DEFAULT_OVERVIEW_HALF, sanitizeOverviewHalf } = loadTs("lib/overview.ts");
  assert.deepEqual([...DEFAULT_OVERVIEW_HALF], ["tasks", "applications"]);
  assert.deepEqual(sanitizeOverviewHalf(undefined), ["tasks", "applications"]);
  assert.deepEqual(sanitizeOverviewHalf(null), ["tasks", "applications"]);
  assert.deepEqual(sanitizeOverviewHalf("tasks"), ["tasks", "applications"]);
  // Explicit empty list is respected: user turned every section full width.
  assert.deepEqual(sanitizeOverviewHalf([]), []);
  // Valid keys kept, duplicates and unknown entries dropped.
  assert.deepEqual(sanitizeOverviewHalf(["calendar", "bogus", "calendar", 9, "tasks"]), [
    "calendar",
    "tasks",
  ]);
});

test("parseOverviewPreferences includes the half-width list", () => {
  const { DEFAULT_OVERVIEW_HALF, parseOverviewPreferences } = loadTs("lib/overview.ts");
  assert.deepEqual(parseOverviewPreferences({}).half, [...DEFAULT_OVERVIEW_HALF]);
  assert.deepEqual(
    parseOverviewPreferences({ overview_half: ["notes", "notes", "bad"] }).half,
    ["notes"]
  );
});

test("buildOverviewRows pairs only adjacent half-width sections", () => {
  const { buildOverviewRows } = loadTs("lib/overview.ts");
  const order = ["attention", "tasks", "applications", "tracks", "momentum", "calendar", "notes"];

  // Default layout: tasks + applications sit side by side, full-width sections alone.
  assert.deepEqual(buildOverviewRows(order, [], ["tasks", "applications"]), [
    ["attention"],
    ["tasks", "applications"],
    ["tracks"],
    ["momentum"],
    ["calendar"],
    ["notes"],
  ]);

  // Hidden section breaks the pair: the remaining half-width section is alone.
  assert.deepEqual(buildOverviewRows(order, ["applications"], ["tasks", "applications"]), [
    ["attention"],
    ["tasks"],
    ["tracks"],
    ["momentum"],
    ["calendar"],
    ["notes"],
  ]);

  // Reordered so they are no longer adjacent: no pairing across a gap.
  assert.deepEqual(
    buildOverviewRows(["tasks", "calendar", "applications"], [], ["tasks", "applications"]),
    [["tasks"], ["calendar"], ["applications"]]
  );

  // User-marked pair beyond the defaults.
  assert.deepEqual(
    buildOverviewRows(["momentum", "calendar", "notes"], [], ["momentum", "calendar"]),
    [["momentum", "calendar"], ["notes"]]
  );

  // Empty half list: every section full width.
  assert.deepEqual(buildOverviewRows(["tasks", "applications"], [], []), [
    ["tasks"],
    ["applications"],
  ]);

  // Three half-width in a row: pairs left to right, third moves to its own row.
  assert.deepEqual(
    buildOverviewRows(["tasks", "applications", "notes"], [], ["tasks", "applications", "notes"]),
    [["tasks", "applications"], ["notes"]]
  );

  // Earlier half-width left unpaired can still pair with the next section.
  assert.deepEqual(
    buildOverviewRows(["tasks", "notes", "applications"], [], ["tasks", "applications"]),
    [["tasks"], ["notes"], ["applications"]]
  );
});
