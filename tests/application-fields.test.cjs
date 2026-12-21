const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { test } = require("node:test");
const { createLoader, root } = require("./helpers/load-ts.cjs");

const loadTs = createLoader();
const { HACKATHON_CHECKLIST, checklistProgress, sanitizeChecklist } =
  loadTs("lib/submission-checklist.ts");

const REQUIRED_KEYS = [
  "repo_public",
  "demo_video",
  "writeup",
  "screenshots",
  "tools_credited",
  "rules_read",
  "ai_usage",
];

test("hackathon checklist defines the canonical keys with labels", () => {
  const keys = HACKATHON_CHECKLIST.map((item) => item.key);
  for (const key of REQUIRED_KEYS) assert.ok(keys.includes(key), `missing ${key}`);
  for (const item of HACKATHON_CHECKLIST) {
    assert.equal(typeof item.label, "string");
    assert.ok(item.label.length > 0);
  }
});

test("sanitizeChecklist keeps known boolean keys and drops unknown ones", () => {
  assert.deepEqual(
    sanitizeChecklist({
      repo_public: true,
      demo_video: false,
      unknown_key: true,
      writeup: 1,
    }),
    { repo_public: true, demo_video: false, writeup: true }
  );
  assert.deepEqual(sanitizeChecklist(null), {});
  assert.deepEqual(sanitizeChecklist(["repo_public"]), {});
});

test("checklistProgress counts only canonical checked items", () => {
  assert.deepEqual(checklistProgress({}), {
    done: 0,
    total: HACKATHON_CHECKLIST.length,
    percent: 0,
  });
  const half = Object.fromEntries(
    HACKATHON_CHECKLIST.slice(0, Math.floor(HACKATHON_CHECKLIST.length / 2)).map((i) => [
      i.key,
      true,
    ])
  );
  const progress = checklistProgress(half);
  assert.equal(progress.done, Math.floor(HACKATHON_CHECKLIST.length / 2));
  assert.equal(progress.total, HACKATHON_CHECKLIST.length);
  assert.equal(
    progress.percent,
    Math.round((progress.done / progress.total) * 100)
  );
  assert.equal(checklistProgress({ unknown_key: true }).done, 0);
  assert.deepEqual(
    checklistProgress(Object.fromEntries(HACKATHON_CHECKLIST.map((i) => [i.key, true]))),
    { done: HACKATHON_CHECKLIST.length, total: HACKATHON_CHECKLIST.length, percent: 100 }
  );
});

test("applications page selects the new job and hackathon columns", () => {
  const page = fs.readFileSync(
    path.join(root, "app/(app)/applications/page.tsx"),
    "utf8"
  );
  for (const column of ["resume_version", "job_description", "interviews"]) {
    assert.ok(page.includes(column), `job select missing ${column}`);
  }
  assert.ok(page.includes("submission_checklist"), "hackathon select missing submission_checklist");
});

test("applications actions expose checklist save and validate new fields", () => {
  const source = fs.readFileSync(
    path.join(root, "lib/actions/applications.ts"),
    "utf8"
  );
  assert.match(
    source,
    /export async function saveHackathonChecklist\(\s*id: string,\s*checklist: Record<string, boolean>\s*\): Promise<ActionResult>/
  );
  for (const token of ["resume_version", "job_description", "interviews", "submission_checklist"]) {
    assert.ok(source.includes(token), `actions missing ${token}`);
  }
});
