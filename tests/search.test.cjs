const assert = require("node:assert/strict");
const { test } = require("node:test");
const { createLoader } = require("./helpers/load-ts.cjs");

const loadTs = createLoader();
const { rankResults, parseQuickCapture } = loadTs("lib/search.ts");

const items = [
  { id: "1", title: "Finish portfolio", subtitle: "High priority" },
  { id: "2", title: "Portfolio review", subtitle: null },
  { id: "3", title: "Apply to Vercel", subtitle: "Job application" },
  { id: "4", title: "Draft notes", subtitle: "Mentions portfolio in content" },
];

test("rankResults returns [] for empty or whitespace query", () => {
  assert.deepEqual(rankResults(items, ""), []);
  assert.deepEqual(rankResults(items, "   "), []);
});

test("rankResults matches case-insensitively and ignores non-matches", () => {
  const result = rankResults(items, "VERCEL");
  assert.deepEqual(result.map((r) => r.id), ["3"]);
});

test("rankResults ranks prefix matches above substring matches", () => {
  const result = rankResults(items, "portfolio");
  // "Finish portfolio" (word-start in title) and "Portfolio review" (title start)
  // outrank the subtitle-only hit.
  assert.equal(result[result.length - 1].id, "4");
  assert.deepEqual(new Set(result.slice(0, 2).map((r) => r.id)), new Set(["1", "2"]));
});

test("rankResults requires every token to match", () => {
  const result = rankResults(items, "apply vercel");
  assert.deepEqual(result.map((r) => r.id), ["3"]);
  assert.deepEqual(rankResults(items, "apply nonexistent"), []);
});

test("rankResults is stable for equal scores", () => {
  const tied = [
    { id: "a", title: "alpha task", subtitle: null },
    { id: "b", title: "beta alpha", subtitle: null },
  ];
  // Both contain "alpha" at a word start; original order is preserved.
  assert.deepEqual(rankResults(tied, "alpha").map((r) => r.id), ["a", "b"]);
});

test("rankResults matches across title and subtitle tokens", () => {
  const result = rankResults(items, "portfolio high");
  assert.deepEqual(result.map((r) => r.id), ["1"]);
});

test("parseQuickCapture plain text keeps title with collapsed spaces", () => {
  assert.deepEqual(parseQuickCapture("  buy   milk  ", "2026-12-21"), {
    title: "buy milk",
  });
});

test("parseQuickCapture empty text returns empty title", () => {
  assert.deepEqual(parseQuickCapture("   ", "2026-12-21"), { title: "" });
});

test("parseQuickCapture today and tomorrow", () => {
  assert.deepEqual(parseQuickCapture("submit report today", "2026-12-21"), {
    title: "submit report",
    due_date: "2026-12-21",
  });
  assert.deepEqual(parseQuickCapture("submit report tomorrow", "2026-12-21"), {
    title: "submit report",
    due_date: "2026-12-22",
  });
});

test("parseQuickCapture month rollover works", () => {
  assert.deepEqual(parseQuickCapture("pay rent tomorrow", "2026-12-31"), {
    title: "pay rent",
    due_date: "2027-01-01",
  });
});

test("parseQuickCapture weekday resolves to next occurrence", () => {
  // 2026-12-21 is a Monday.
  assert.deepEqual(parseQuickCapture("gym monday", "2026-12-21"), {
    title: "gym",
    due_date: "2026-12-28",
  });
  assert.deepEqual(parseQuickCapture("gym friday", "2026-12-21"), {
    title: "gym",
    due_date: "2026-12-25",
  });
  assert.deepEqual(parseQuickCapture("gym sunday", "2026-12-21"), {
    title: "gym",
    due_date: "2026-12-27",
  });
});

test("parseQuickCapture supports in N days and next week", () => {
  assert.deepEqual(parseQuickCapture("follow up in 3 days", "2026-12-21"), {
    title: "follow up",
    due_date: "2026-12-24",
  });
  assert.deepEqual(parseQuickCapture("review next week", "2026-12-21"), {
    title: "review",
    due_date: "2026-12-28",
  });
});

test("parseQuickCapture explicit YYYY-MM-DD wins and rejects invalid dates", () => {
  assert.deepEqual(parseQuickCapture("ship 2027-02-01", "2026-12-21"), {
    title: "ship",
    due_date: "2027-02-01",
  });
  // Invalid calendar date is left untouched in the title.
  assert.deepEqual(parseQuickCapture("ship 2027-02-31", "2026-12-21"), {
    title: "ship 2027-02-31",
  });
});

test("parseQuickCapture priority tokens", () => {
  assert.deepEqual(parseQuickCapture("fix bug !high", "2026-12-21"), {
    title: "fix bug",
    priority: "High",
  });
  assert.deepEqual(parseQuickCapture("fix bug !med", "2026-12-21"), {
    title: "fix bug",
    priority: "Medium",
  });
  assert.deepEqual(parseQuickCapture("fix bug !low", "2026-12-21"), {
    title: "fix bug",
    priority: "Low",
  });
  assert.deepEqual(parseQuickCapture("fix bug p1", "2026-12-21"), {
    title: "fix bug",
    priority: "High",
  });
  assert.deepEqual(parseQuickCapture("fix bug p2", "2026-12-21"), {
    title: "fix bug",
    priority: "Medium",
  });
  assert.deepEqual(parseQuickCapture("fix bug p3", "2026-12-21"), {
    title: "fix bug",
    priority: "Low",
  });
});

test("parseQuickCapture does not treat p1 inside a word as priority", () => {
  assert.deepEqual(parseQuickCapture("step1 review", "2026-12-21"), {
    title: "step1 review",
  });
});

test("parseQuickCapture trailing #tag becomes category", () => {
  assert.deepEqual(parseQuickCapture("buy milk #groceries", "2026-12-21"), {
    title: "buy milk",
    category: "groceries",
  });
});

test("parseQuickCapture combines date, priority and category", () => {
  assert.deepEqual(
    parseQuickCapture("finish deck tomorrow !high #work", "2026-12-21"),
    {
      title: "finish deck",
      due_date: "2026-12-22",
      priority: "High",
      category: "work",
    }
  );
});

test("parseQuickCapture falls back to original text when only tokens were typed", () => {
  assert.deepEqual(parseQuickCapture("tomorrow", "2026-12-21"), {
    title: "tomorrow",
    due_date: "2026-12-22",
  });
  assert.deepEqual(parseQuickCapture("!high", "2026-12-21"), {
    title: "!high",
    priority: "High",
  });
});

test("parseQuickCapture is deterministic for a given todayISO", () => {
  const a = parseQuickCapture("report tomorrow #work", "2026-12-21");
  const b = parseQuickCapture("report tomorrow #work", "2026-12-21");
  assert.deepEqual(a, b);
});

test("orIlikeFilter quotes the value so commas and parens are literal", () => {
  const { orIlikeFilter, escapeLikePattern } = loadTs("lib/search.ts");
  assert.equal(escapeLikePattern("50%_done\\"), "50\\%\\_done\\\\");
  assert.equal(orIlikeFilter("title", "a,b(c)"), 'title.ilike."%a,b(c)%"');
  assert.equal(orIlikeFilter("title", 'say "hi"'), 'title.ilike."%say \\"hi\\"%\"');
});
