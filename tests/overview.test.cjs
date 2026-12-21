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
  const fallback = { hidden: [], order: [...DEFAULT_OVERVIEW_ORDER] };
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
