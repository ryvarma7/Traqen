/** Pure RFC 5545 iCalendar generator for Traqen's all-day date-only events.
 *  No I/O, no framework imports — the ICS route and the test suite both call
 *  this directly. Every date in Traqen is YYYY-MM-DD (date-only), so events
 *  are emitted as all-day VEVENTs with DTSTART;VALUE=DATE and an exclusive
 *  DTEND on the following day. */

import { addDaysISO, isValidDateOnly } from "@/lib/dates";

export type IcsEvent = {
  uid: string;
  /** YYYY-MM-DD date-only. */
  date: string;
  title: string;
  description?: string;
  allDay: true;
};

const CRLF = "\r\n";
const MAX_LINE_OCTETS = 75;

/** RFC 5545 TEXT escaping: backslash, semicolon, comma, and newlines. */
export function escapeIcsText(value: string): string {
  return value
    .replace(/\r\n?/g, "\n")
    .replace(/\\/g, "\\\\")
    .replace(/\n/g, "\\n")
    .replace(/;/g, "\\;")
    .replace(/,/g, "\\,");
}

/** Fold a content line at 75 octets without splitting a UTF-8 code point.
 *  Continuation lines begin with a single space (which counts toward the 75). */
export function foldIcsLine(line: string): string {
  if (Buffer.byteLength(line, "utf8") <= MAX_LINE_OCTETS) return line;
  const parts: string[] = [];
  let current = "";
  let currentBytes = 0;
  let limit = MAX_LINE_OCTETS;
  for (const char of line) {
    const charBytes = Buffer.byteLength(char, "utf8");
    if (currentBytes + charBytes > limit) {
      parts.push(current);
      current = "";
      currentBytes = 0;
      limit = MAX_LINE_OCTETS - 1; // continuation line carries the leading space
    }
    current += char;
    currentBytes += charBytes;
  }
  if (current) parts.push(current);
  return parts.join(`${CRLF} `);
}

/** YYYY-MM-DD -> YYYYMMDD (date-only form for VALUE=DATE properties). */
function icsDate(dateISO: string): string {
  return dateISO.replace(/-/g, "");
}

/** UTC timestamp for DTSTAMP, e.g. 20261221T093000Z. */
function icsTimestamp(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return (
    `${date.getUTCFullYear()}${pad(date.getUTCMonth() + 1)}${pad(date.getUTCDate())}` +
    `T${pad(date.getUTCHours())}${pad(date.getUTCMinutes())}${pad(date.getUTCSeconds())}Z`
  );
}

export function buildIcs({
  calendarName,
  events,
  now = new Date(),
}: {
  calendarName: string;
  events: IcsEvent[];
  now?: Date;
}): string {
  const dtstamp = icsTimestamp(now);
  const lines: string[] = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Traqen//Calendar//EN",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    `X-WR-CALNAME:${escapeIcsText(calendarName)}`,
    "REFRESH-INTERVAL;VALUE=DURATION:PT1H",
    "X-PUBLISHED-TTL:PT1H",
  ];

  const seenUids = new Set<string>();
  for (const event of events) {
    if (!isValidDateOnly(event.date)) continue;
    if (seenUids.has(event.uid)) continue;
    seenUids.add(event.uid);

    const title = escapeIcsText(event.title);
    lines.push("BEGIN:VEVENT");
    lines.push(`UID:${escapeIcsText(event.uid)}`);
    lines.push(`DTSTAMP:${dtstamp}`);
    lines.push(`DTSTART;VALUE=DATE:${icsDate(event.date)}`);
    lines.push(`DTEND;VALUE=DATE:${icsDate(addDaysISO(event.date, 1))}`);
    lines.push(`SUMMARY:${title}`);
    if (event.description && event.description.trim()) {
      lines.push(`DESCRIPTION:${escapeIcsText(event.description)}`);
    }
    lines.push("BEGIN:VALARM");
    lines.push("ACTION:DISPLAY");
    lines.push(`DESCRIPTION:${title}`);
    // Fires at the start of the all-day event (00:00 local on the due date).
    lines.push("TRIGGER:PT0S");
    lines.push("END:VALARM");
    lines.push("END:VEVENT");
  }

  lines.push("END:VCALENDAR");
  return lines.map(foldIcsLine).join(CRLF) + CRLF;
}

/** Statuses whose items are finished/cancelled and stay out of the feed. */
const JOB_SKIP_STATUSES = new Set(["Rejected", "Withdrawn"]);
const HACKATHON_SKIP_STATUSES = new Set(["Not selected", "Withdrawn"]);

/** Turn raw table rows into ICS events with stable UIDs. Pure, so the route
 *  and the tests share the exact same selection rules. */
export function collectIcsEvents(input: {
  tasks: { id: string; title: string; status: string; due_date: string | null }[];
  jobs: {
    id: string;
    company: string;
    role_type?: string | null;
    status: string;
    deadline: string | null;
    follow_up_date: string | null;
  }[];
  hackathons: {
    id: string;
    hackathon_name: string;
    status: string;
    start_date: string | null;
    deadline: string | null;
    follow_up_date: string | null;
  }[];
  tracks: { id: string; title: string }[];
  trackItems: {
    id: string;
    track_id: string;
    title: string;
    status: string;
    target_date: string | null;
  }[];
}): IcsEvent[] {
  const events: IcsEvent[] = [];
  const trackTitles = new Map(input.tracks.map((t) => [t.id, t.title]));

  for (const task of input.tasks) {
    if (task.status === "Done" || !task.due_date) continue;
    events.push({
      uid: `task-${task.id}-due@traqen`,
      date: task.due_date,
      title: `Task: ${task.title}`,
      description: `Status: ${task.status}`,
      allDay: true,
    });
  }

  for (const job of input.jobs) {
    if (JOB_SKIP_STATUSES.has(job.status)) continue;
    const details = [job.role_type ? `Role: ${job.role_type}` : null, `Status: ${job.status}`]
      .filter(Boolean)
      .join("\n");
    if (job.deadline) {
      events.push({
        uid: `job-${job.id}-deadline@traqen`,
        date: job.deadline,
        title: `Job deadline: ${job.company}`,
        description: details,
        allDay: true,
      });
    }
    if (job.follow_up_date) {
      events.push({
        uid: `job-${job.id}-followup@traqen`,
        date: job.follow_up_date,
        title: `Job follow-up: ${job.company}`,
        description: details,
        allDay: true,
      });
    }
  }

  for (const hackathon of input.hackathons) {
    if (HACKATHON_SKIP_STATUSES.has(hackathon.status)) continue;
    const details = `Status: ${hackathon.status}`;
    if (hackathon.deadline) {
      events.push({
        uid: `hackathon-${hackathon.id}-deadline@traqen`,
        date: hackathon.deadline,
        title: `Hackathon deadline: ${hackathon.hackathon_name}`,
        description: details,
        allDay: true,
      });
    }
    if (hackathon.start_date) {
      events.push({
        uid: `hackathon-${hackathon.id}-start@traqen`,
        date: hackathon.start_date,
        title: `Hackathon starts: ${hackathon.hackathon_name}`,
        description: details,
        allDay: true,
      });
    }
    if (hackathon.follow_up_date) {
      events.push({
        uid: `hackathon-${hackathon.id}-followup@traqen`,
        date: hackathon.follow_up_date,
        title: `Hackathon follow-up: ${hackathon.hackathon_name}`,
        description: details,
        allDay: true,
      });
    }
  }

  for (const item of input.trackItems) {
    if (item.status === "Done" || !item.target_date) continue;
    const trackTitle = trackTitles.get(item.track_id);
    events.push({
      uid: `track-${item.id}-${item.target_date}@traqen`,
      date: item.target_date,
      title: trackTitle ? `${trackTitle} · ${item.title}` : item.title,
      description: `Status: ${item.status}`,
      allDay: true,
    });
  }

  return events;
}
