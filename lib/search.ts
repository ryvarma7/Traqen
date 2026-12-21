import { addDaysISO, isValidDateOnly, parseDateOnly } from "@/lib/dates";

export type SearchResultType = "task" | "note" | "job" | "hackathon" | "track";

export type SearchResult = {
  id: string;
  type: SearchResultType;
  title: string;
  subtitle: string | null;
  href: string;
  date?: string | null;
};

export type QuickCapturePriority = "High" | "Medium" | "Low";

export type ParsedQuickCapture = {
  title: string;
  due_date?: string;
  priority?: QuickCapturePriority;
  category?: string;
};

type Rankable = Pick<SearchResult, "title" | "subtitle">;

function isWordStart(text: string, index: number): boolean {
  if (index <= 0) return true;
  return !/[a-z0-9]/.test(text[index - 1]);
}

function scoreTokens(title: string, subtitle: string, tokens: string[], query: string): number | null {
  let score = 0;
  for (const token of tokens) {
    const titleIndex = title.indexOf(token);
    if (titleIndex !== -1) {
      score += isWordStart(title, titleIndex) ? 4 : 2;
      continue;
    }
    const subtitleIndex = subtitle.indexOf(token);
    if (subtitleIndex === -1) return null;
    score += isWordStart(subtitle, subtitleIndex) ? 1.5 : 1;
  }
  if (title === query) score += 8;
  else if (title.startsWith(query)) score += 4;
  return score;
}

/**
 * Case-insensitive token match over title and subtitle. Every token must match
 * somewhere; prefix (word-start) matches score above plain substring matches.
 * Empty queries return an empty list, and ties keep their original order.
 */
export function rankResults<T extends Rankable>(items: readonly T[], query: string): T[] {
  const normalized = query.trim().toLowerCase();
  if (!normalized) return [];
  const tokens = normalized.split(/\s+/).filter(Boolean);
  if (tokens.length === 0) return [];

  const scored: { item: T; score: number; index: number }[] = [];
  items.forEach((item, index) => {
    const title = (item.title ?? "").toLowerCase();
    const subtitle = (item.subtitle ?? "").toLowerCase();
    const score = scoreTokens(title, subtitle, tokens, normalized);
    if (score !== null) scored.push({ item, score, index });
  });

  scored.sort((a, b) => (b.score - a.score) || (a.index - b.index));
  return scored.map((entry) => entry.item);
}

const WEEKDAYS: Record<string, number> = {
  sunday: 0,
  sun: 0,
  monday: 1,
  mon: 1,
  tuesday: 2,
  tue: 2,
  tues: 2,
  wednesday: 3,
  wed: 3,
  thursday: 4,
  thu: 4,
  thur: 4,
  thurs: 4,
  friday: 5,
  fri: 5,
  saturday: 6,
  sat: 6,
};

const PRIORITY_TOKENS: Record<string, QuickCapturePriority> = {
  high: "High",
  med: "Medium",
  medium: "Medium",
  low: "Low",
  p1: "High",
  p2: "Medium",
  p3: "Low",
};

/** Escapes characters with meaning in a SQL LIKE/ILIKE pattern so the user's
 *  text is matched literally. PostgREST `or=(...)` quoting is handled by
 *  `orIlikeFilter` — backslash-escaping reserved punctuation there is not
 *  enough, because the filter parser splits on commas/parens before LIKE runs. */
export function escapeLikePattern(input: string): string {
  return input.replace(/[\\%_]/g, (ch) => `\\${ch}`);
}

/** Builds a quoted PostgREST `or` branch for an ILIKE search: reserved
 *  characters (commas, parens, quotes, dots) inside the double-quoted value
 *  are treated literally by the filter parser. */
export function orIlikeFilter(column: string, query: string): string {
  const pattern = `%${escapeLikePattern(query)}%`.replace(/"/g, '\\"');
  return `${column}.ilike."${pattern}"`;
}

function collapse(text: string): string {
  return text.replace(/\s+/g, " ").trim();
}

function nextWeekday(todayISO: string, weekday: number): string {
  const current = parseDateOnly(todayISO).getDay();
  let delta = (weekday - current + 7) % 7;
  // "monday" said on a Monday means the upcoming Monday, not today.
  if (delta === 0) delta = 7;
  return addDaysISO(todayISO, delta);
}

/**
 * Natural-language-lite quick-capture parser. Recognizes a due date (today,
 * tomorrow, weekday name, "in N days", "next week", explicit YYYY-MM-DD), a
 * priority (!high/!med/!low or p1/p2/p3) and a trailing #tag category. Matched
 * tokens are removed from the title; an empty remainder falls back to the
 * original trimmed text.
 */
export function parseQuickCapture(text: string, todayISO: string): ParsedQuickCapture {
  const original = text.trim();
  if (!original) return { title: "" };

  let working = original;
  let due_date: string | undefined;
  let priority: QuickCapturePriority | undefined;
  let category: string | undefined;

  const validToday = isValidDateOnly(todayISO);

  // Explicit calendar date wins over relative words.
  const explicit = working.match(/\b(\d{4}-\d{2}-\d{2})\b/);
  if (explicit && isValidDateOnly(explicit[1])) {
    due_date = explicit[1];
    working = working.replace(explicit[0], " ");
  }

  if (!due_date && validToday) {
    const inDays = working.match(/\bin\s+(\d{1,4})\s+days?\b/i);
    if (inDays) {
      due_date = addDaysISO(todayISO, Math.min(Number(inDays[1]), 3650));
      working = working.replace(inDays[0], " ");
    }
  }

  if (!due_date && validToday) {
    const nextWeek = working.match(/\bnext\s+week\b/i);
    if (nextWeek) {
      due_date = addDaysISO(todayISO, 7);
      working = working.replace(nextWeek[0], " ");
    }
  }

  if (!due_date && validToday) {
    const today = working.match(/\btoday\b/i);
    if (today) {
      due_date = todayISO;
      working = working.replace(today[0], " ");
    }
  }

  if (!due_date && validToday) {
    const tomorrow = working.match(/\btomorrow\b/i);
    if (tomorrow) {
      due_date = addDaysISO(todayISO, 1);
      working = working.replace(tomorrow[0], " ");
    }
  }

  if (!due_date && validToday) {
    const weekday = working.match(
      /\b(sunday|monday|tuesday|wednesday|thursday|friday|saturday|sun|mon|tues|tue|wed|thurs|thur|thu|fri|sat)\b/i
    );
    if (weekday) {
      due_date = nextWeekday(todayISO, WEEKDAYS[weekday[1].toLowerCase()]);
      working = working.replace(weekday[0], " ");
    }
  }

  // Priority: first token wins; every priority token is stripped.
  const priorityPattern = /(?:!|(?<![\w!]))(high|med|medium|low|p[123])\b/gi;
  let match: RegExpExecArray | null;
  const priorityMatches: string[] = [];
  while ((match = priorityPattern.exec(working)) !== null) {
    const token = match[1].toLowerCase();
    if (!priority && token in PRIORITY_TOKENS) priority = PRIORITY_TOKENS[token];
    priorityMatches.push(match[0]);
  }
  for (const token of priorityMatches) {
    working = working.replace(token, " ");
  }

  // Trailing #tag becomes the category.
  const tag = working.match(/(?:^|\s)#([A-Za-z0-9][\w-]*)\s*$/);
  if (tag) {
    category = tag[1];
    working = working.slice(0, tag.index).trimEnd();
  }

  const title = collapse(working) || original;

  return {
    title,
    ...(due_date ? { due_date } : {}),
    ...(priority ? { priority } : {}),
    ...(category ? { category } : {}),
  };
}
