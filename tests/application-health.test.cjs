const assert = require("node:assert/strict");
const { test } = require("node:test");
const { createLoader } = require("./helpers/load-ts.cjs");

const loadTs = createLoader();
const {
  STALE_DAYS,
  staleThresholdDays,
  ACTIVE_JOB_FOLLOW_UP_STATUSES,
  ACTIVE_HACKATHON_FOLLOW_UP_STATUSES,
  daysSinceApplied,
  isStaleApplication,
  isStaleHackathon,
  needsFollowUp,
  buildFollowUpSuggestion,
  interviewSummary,
} = loadTs("lib/application-health.ts");

const TODAY = "2026-12-21";

function job(overrides = {}) {
  return {
    id: "job-1",
    company: "Acme",
    role_type: "Frontend",
    status: "Applied",
    stage_detail: null,
    priority: "Medium",
    location_mode: null,
    start_date: null,
    end_date: null,
    deadline: null,
    applied_date: "2026-12-07",
    follow_up_date: null,
    application_link: null,
    source: null,
    contact_person: null,
    resume_version: null,
    job_description: null,
    interviews: [],
    notes: null,
    ...overrides,
  };
}

function hackathon(overrides = {}) {
  return {
    id: "hack-1",
    hackathon_name: "HackFest",
    organizing_company: null,
    type: null,
    purpose: null,
    theme_track: null,
    track_details: null,
    mode: null,
    team_size: null,
    team_members: null,
    status: "Applied",
    round_detail: null,
    priority: "Medium",
    start_date: null,
    end_date: null,
    deadline: null,
    applied_date: "2026-12-07",
    follow_up_date: null,
    application_link: null,
    source: null,
    result_rank: null,
    project_link: null,
    submission_checklist: {},
    notes: null,
    ...overrides,
  };
}

test("stale threshold constants agree and equal 14", () => {
  assert.equal(STALE_DAYS, 14);
  assert.equal(staleThresholdDays, 14);
  assert.ok(ACTIVE_JOB_FOLLOW_UP_STATUSES.has("Applied"));
  assert.ok(ACTIVE_HACKATHON_FOLLOW_UP_STATUSES.has("In progress"));
});

test("daysSinceApplied counts whole days from applied_date", () => {
  assert.equal(daysSinceApplied(job({ applied_date: "2026-12-21" }), TODAY), 0);
  assert.equal(daysSinceApplied(job({ applied_date: "2026-12-07" }), TODAY), 14);
  assert.equal(daysSinceApplied(job({ applied_date: "2026-12-08" }), TODAY), 13);
  // Future applied date yields a negative count rather than throwing.
  assert.equal(daysSinceApplied(job({ applied_date: "2026-12-25" }), TODAY), -4);
});

test("daysSinceApplied returns null for missing or invalid dates", () => {
  assert.equal(daysSinceApplied(job({ applied_date: null }), TODAY), null);
  assert.equal(daysSinceApplied(job({ applied_date: "" }), TODAY), null);
  assert.equal(daysSinceApplied(job({ applied_date: "not-a-date" }), TODAY), null);
  assert.equal(daysSinceApplied(job({ applied_date: "2026-02-31" }), TODAY), null);
  assert.equal(daysSinceApplied(job({ applied_date: "2026-12-07" }), "bad-today"), null);
});

test("isStaleApplication: boundary at 13 vs 14 days", () => {
  // 13 days: not yet stale.
  assert.equal(
    isStaleApplication(job({ applied_date: "2026-12-08" }), TODAY),
    false
  );
  // 14 days: stale.
  assert.equal(
    isStaleApplication(job({ applied_date: "2026-12-07" }), TODAY),
    true
  );
  // 15 days: stale.
  assert.equal(
    isStaleApplication(job({ applied_date: "2026-12-06" }), TODAY),
    true
  );
});

test("isStaleApplication: active statuses can go stale, terminal/pre-submission cannot", () => {
  const staleDate = "2026-11-01";
  for (const status of ["Applied", "Interview", "Shortlisted"]) {
    assert.equal(isStaleApplication(job({ status, applied_date: staleDate }), TODAY), true, status);
  }
  for (const status of ["Saved", "Offer", "Rejected", "Withdrawn"]) {
    assert.equal(isStaleApplication(job({ status, applied_date: staleDate }), TODAY), false, status);
  }
});

test("isStaleApplication: a follow-up scheduled today or later suppresses stale", () => {
  const staleDate = "2026-11-01";
  // Future follow-up: not stale.
  assert.equal(
    isStaleApplication(job({ applied_date: staleDate, follow_up_date: "2026-12-22" }), TODAY),
    false
  );
  // Follow-up today: still covered, not stale.
  assert.equal(
    isStaleApplication(job({ applied_date: staleDate, follow_up_date: TODAY }), TODAY),
    false
  );
  // Follow-up in the past: stale again.
  assert.equal(
    isStaleApplication(job({ applied_date: staleDate, follow_up_date: "2026-12-20" }), TODAY),
    true
  );
  // Invalid follow-up date is ignored.
  assert.equal(
    isStaleApplication(job({ applied_date: staleDate, follow_up_date: "garbage" }), TODAY),
    true
  );
});

test("isStaleApplication: missing applied_date is never stale", () => {
  assert.equal(isStaleApplication(job({ applied_date: null }), TODAY), false);
  assert.equal(isStaleApplication(job({ applied_date: "" }), TODAY), false);
});

test("isStaleHackathon: mirrors the job rules for hackathon statuses", () => {
  const staleDate = "2026-11-01";
  for (const status of ["Applied", "Shortlisted", "In progress"]) {
    assert.equal(isStaleHackathon(hackathon({ status, applied_date: staleDate }), TODAY), true, status);
  }
  for (const status of ["Saved", "Winner", "Not selected", "Withdrawn"]) {
    assert.equal(isStaleHackathon(hackathon({ status, applied_date: staleDate }), TODAY), false, status);
  }
  // 13 days is not stale, 14 is.
  assert.equal(isStaleHackathon(hackathon({ applied_date: "2026-12-08" }), TODAY), false);
  assert.equal(isStaleHackathon(hackathon({ applied_date: "2026-12-07" }), TODAY), true);
  // Future follow-up suppresses stale.
  assert.equal(
    isStaleHackathon(hackathon({ applied_date: staleDate, follow_up_date: "2026-12-25" }), TODAY),
    false
  );
  // Missing applied_date.
  assert.equal(isStaleHackathon(hackathon({ applied_date: null }), TODAY), false);
});

test("needsFollowUp filters stale jobs and hackathons from a mixed list", () => {
  const staleJob = job({ id: "stale-job", applied_date: "2026-11-01" });
  const freshJob = job({ id: "fresh-job", applied_date: "2026-12-15" });
  const staleHack = hackathon({ id: "stale-hack", applied_date: "2026-11-01" });
  const doneHack = hackathon({ id: "done-hack", status: "Winner", applied_date: "2026-11-01" });
  const list = [staleJob, freshJob, staleHack, doneHack];
  assert.deepEqual(
    needsFollowUp(list, TODAY).map((item) => item.id),
    ["stale-job", "stale-hack"]
  );
  assert.equal(needsFollowUp([], TODAY).length, 0);
});

test("buildFollowUpSuggestion produces a polite message naming the target", () => {
  const jobMsg = buildFollowUpSuggestion("job", "Acme", "Frontend Engineer");
  assert.match(jobMsg, /Acme/);
  assert.match(jobMsg, /Frontend Engineer/);
  assert.match(jobMsg, /follow up/i);
  assert.ok(jobMsg.split("\n").filter(Boolean).length >= 3);

  const jobNoRole = buildFollowUpSuggestion("job", "Acme");
  assert.match(jobNoRole, /Acme/);
  assert.doesNotMatch(jobNoRole, / for the /);

  const hackMsg = buildFollowUpSuggestion("hackathon", "HackFest");
  assert.match(hackMsg, /HackFest/);
  assert.match(hackMsg, /follow up/i);
  assert.match(hackMsg, /status/i);
});

test("interviewSummary: empty and populated", () => {
  assert.deepEqual(interviewSummary(job({ interviews: [] })), {
    count: 0,
    lastOutcome: null,
    nextPending: null,
  });

  const rounds = [
    { id: "r1", date: "2026-11-10", round: "Screen", outcome: "Passed", questions: "", notes: "" },
    { id: "r2", date: "2026-12-01", round: "Technical", outcome: "Pending", questions: "", notes: "" },
    { id: "r3", date: "2026-11-20", round: "Manager", outcome: "Scheduled", questions: "", notes: "" },
  ];
  const summary = interviewSummary(job({ interviews: rounds }));
  assert.equal(summary.count, 3);
  // Latest by date is the Dec 1 technical round.
  assert.equal(summary.lastOutcome, "Pending");
  // Earliest pending/scheduled round in date order.
  assert.equal(summary.nextPending.id, "r3");
});
