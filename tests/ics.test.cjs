const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { test } = require("node:test");
const { createLoader, root } = require("./helpers/load-ts.cjs");

const loadTs = createLoader();
const { buildIcs, collectIcsEvents, escapeIcsText, foldIcsLine } = loadTs("lib/ics.ts");

test("buildIcs emits a valid VCALENDAR skeleton with all-day VEVENTs", () => {
  const ics = buildIcs({
    calendarName: "Traqen",
    events: [
      { uid: "task-1-due@traqen", date: "2026-12-31", title: "Submit report", allDay: true },
    ],
    now: new Date("2026-12-21T09:30:00Z"),
  });
  assert.match(ics, /^BEGIN:VCALENDAR\r\n/);
  assert.match(ics, /VERSION:2\.0/);
  assert.match(ics, /PRODID:-\/\/Traqen\/\/Calendar\/\/EN/);
  assert.match(ics, /CALSCALE:GREGORIAN/);
  assert.match(ics, /METHOD:PUBLISH/);
  assert.match(ics, /X-WR-CALNAME:Traqen/);
  assert.match(ics, /BEGIN:VEVENT/);
  assert.match(ics, /UID:task-1-due@traqen/);
  assert.match(ics, /DTSTAMP:20261221T093000Z/);
  assert.match(ics, /DTSTART;VALUE=DATE:20261231/);
  assert.match(ics, /DTEND;VALUE=DATE:20270101/);
  assert.match(ics, /SUMMARY:Submit report/);
  assert.match(ics, /BEGIN:VALARM/);
  assert.match(ics, /TRIGGER:PT0S/);
  assert.match(ics, /END:VALARM/);
  assert.match(ics, /END:VCALENDAR\r\n$/);
  // Every line break is CRLF.
  assert.equal(ics.replace(/\r\n/g, "").includes("\n"), false);
});

test("DTEND rolls over month and year boundaries", () => {
  const ics = buildIcs({
    calendarName: "Traqen",
    events: [{ uid: "a@traqen", date: "2026-02-28", title: "Leap test", allDay: true }],
  });
  assert.match(ics, /DTSTART;VALUE=DATE:20260228/);
  assert.match(ics, /DTEND;VALUE=DATE:20260301/);
});

test("escapeIcsText escapes backslash, semicolon, comma and newlines", () => {
  assert.equal(escapeIcsText("a\\b;c,d\ne"), "a\\\\b\\;c\\,d\\ne");
  assert.equal(escapeIcsText("one\r\ntwo"), "one\\ntwo");
});

test("foldIcsLine keeps lines within 75 octets and folds multibyte safely", () => {
  const long = `SUMMARY:${"é".repeat(60)}`;
  const folded = foldIcsLine(long);
  for (const line of folded.split("\r\n")) {
    assert.ok(Buffer.byteLength(line, "utf8") <= 75, `line too long: ${line}`);
  }
  assert.equal(folded.replace(/\r\n /g, ""), long);
});

test("invalid dates and duplicate UIDs are skipped", () => {
  const ics = buildIcs({
    calendarName: "Traqen",
    events: [
      { uid: "bad@traqen", date: "2026-02-31", title: "Nope", allDay: true },
      { uid: "dup@traqen", date: "2026-03-01", title: "First", allDay: true },
      { uid: "dup@traqen", date: "2026-03-02", title: "Second", allDay: true },
    ],
  });
  assert.doesNotMatch(ics, /Nope/);
  assert.match(ics, /First/);
  assert.doesNotMatch(ics, /Second/);
});

test("collectIcsEvents uses stable UIDs and skips done/cancelled items", () => {
  const events = collectIcsEvents({
    tasks: [
      { id: "t1", title: "Open", status: "To do", due_date: "2026-12-22" },
      { id: "t2", title: "Done", status: "Done", due_date: "2026-12-22" },
      { id: "t3", title: "No date", status: "To do", due_date: null },
    ],
    jobs: [
      {
        id: "j1",
        company: "Acme",
        role_type: "SWE",
        status: "Applied",
        deadline: "2026-12-23",
        follow_up_date: "2026-12-26",
      },
      {
        id: "j2",
        company: "Gone",
        status: "Rejected",
        deadline: "2026-12-24",
        follow_up_date: "2026-12-25",
      },
      {
        id: "j3",
        company: "Left",
        status: "Withdrawn",
        deadline: "2026-12-24",
        follow_up_date: null,
      },
    ],
    hackathons: [
      {
        id: "h1",
        hackathon_name: "Hack",
        status: "In progress",
        start_date: "2027-01-05",
        deadline: "2027-01-01",
        follow_up_date: "2027-01-10",
      },
      {
        id: "h2",
        hackathon_name: "Lost",
        status: "Not selected",
        start_date: "2027-01-05",
        deadline: "2027-01-01",
        follow_up_date: null,
      },
    ],
    tracks: [{ id: "tr1", title: "Learn Rust" }],
    trackItems: [
      { id: "i1", track_id: "tr1", title: "Ownership", status: "To do", target_date: "2027-01-03" },
      { id: "i2", track_id: "tr1", title: "Done step", status: "Done", target_date: "2027-01-04" },
    ],
  });

  const uids = events.map((e) => e.uid);
  assert.deepEqual(uids, [
    "task-t1-due@traqen",
    "job-j1-deadline@traqen",
    "job-j1-followup@traqen",
    "hackathon-h1-deadline@traqen",
    "hackathon-h1-start@traqen",
    "hackathon-h1-followup@traqen",
    "track-i1-2027-01-03@traqen",
  ]);
  const step = events.find((e) => e.uid === "track-i1-2027-01-03@traqen");
  assert.equal(step.title, "Learn Rust · Ownership");
  assert.equal(events.every((e) => e.allDay === true), true);
});

test("ICS route is token-scoped, validates UUID shape and sets calendar headers", () => {
  const source = fs.readFileSync(
    path.join(root, "app/api/calendar/ics/[token]/route.ts"),
    "utf8"
  );
  assert.match(source, /export const runtime = "nodejs"/);
  assert.match(source, /export const dynamic = "force-dynamic"/);
  assert.match(source, /params: Promise<\{ token: string \}>/);
  assert.match(source, /calendar_token/);
  assert.match(source, /status: 404/);
  assert.match(source, /text\/calendar; charset=utf-8/);
  assert.match(source, /filename="traqen\.ics"/);
  assert.match(source, /private, max-age=300/);
  assert.match(source, /createAdminClient/);
  assert.doesNotMatch(source, /email_internal/);
});
