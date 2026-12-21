import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { getVerifiedUser } from "@/lib/supabase/auth";
import { NO_STORE_HEADERS } from "@/lib/notifications/validation";
import {
  escapeLikePattern,
  orIlikeFilter,
  rankResults,
  type SearchResult,
} from "@/lib/search";

type TaskRow = {
  id: string;
  title: string;
  status: string;
  due_date: string | null;
  description: string | null;
  category: string | null;
};

type NoteRow = {
  id: string;
  title: string;
  content: string | null;
  pinned: boolean | null;
  updated_at: string | null;
};

type JobRow = {
  id: string;
  company: string;
  role_type: string | null;
  status: string;
  deadline: string | null;
};

type HackathonRow = {
  id: string;
  hackathon_name: string;
  status: string;
  deadline: string | null;
};

type TrackRow = {
  id: string;
  title: string;
  status: string;
};

function joinSubtitle(parts: (string | null | undefined)[]): string | null {
  const text = parts.filter((part): part is string => Boolean(part && part.trim())).join(" · ");
  return text || null;
}

function noteSnippet(content: string | null): string | null {
  if (!content) return null;
  const line = content
    .split(/\r?\n/)
    .map((l) => l.trim())
    .find(Boolean);
  if (!line) return null;
  return line.length > 90 ? `${line.slice(0, 89).trimEnd()}…` : line;
}

/** Authenticated global search across the user's own records. RLS scopes every
 *  query to auth.uid(); results are re-ranked in memory across all types. */
export async function GET(request: Request) {
  const supabase = await createClient();
  const {
    data: { user },
    error: userError,
  } = await getVerifiedUser(supabase);
  if (userError || !user) {
    return NextResponse.json(
      { error: "Your session has expired. Please sign in again." },
      { status: 401, headers: NO_STORE_HEADERS }
    );
  }

  const raw = new URL(request.url).searchParams.get("q") ?? "";
  const query = raw.trim().slice(0, 100);
  if (!query) {
    return NextResponse.json({ results: [] }, { headers: NO_STORE_HEADERS });
  }

  const pattern = `%${escapeLikePattern(query)}%`;
  const limit = 8;
  const tasksOr = `${orIlikeFilter("title", query)},${orIlikeFilter("description", query)}`;
  const notesOr = `${orIlikeFilter("title", query)},${orIlikeFilter("content", query)}`;
  const jobsOr = `${orIlikeFilter("company", query)},${orIlikeFilter("role_type", query)}`;

  const [tasksRes, notesRes, jobsRes, hackathonsRes, tracksRes] = await Promise.all([
    supabase
      .from("tasks")
      .select("id, title, status, due_date, description, category")
      .or(tasksOr)
      .limit(limit),
    supabase
      .from("notes")
      .select("id, title, content, pinned, updated_at")
      .or(notesOr)
      .limit(limit),
    supabase
      .from("job_applications")
      .select("id, company, role_type, status, deadline")
      .or(jobsOr)
      .limit(limit),
    supabase
      .from("hackathons")
      .select("id, hackathon_name, status, deadline")
      .ilike("hackathon_name", pattern)
      .limit(limit),
    supabase
      .from("learning_tracks")
      .select("id, title, status")
      .ilike("title", pattern)
      .limit(limit),
  ]);

  if (
    tasksRes.error ||
    notesRes.error ||
    jobsRes.error ||
    hackathonsRes.error ||
    tracksRes.error
  ) {
    console.error("[search] query failed");
    return NextResponse.json(
      { error: "Search is unavailable right now. Please try again." },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }

  const results: SearchResult[] = [
    ...((tasksRes.data ?? []) as TaskRow[]).map<SearchResult>((row) => ({
      id: `task:${row.id}`,
      type: "task",
      title: row.title,
      subtitle: joinSubtitle([row.status, row.category]),
      href: "/tasks",
      date: row.due_date,
    })),
    ...((notesRes.data ?? []) as NoteRow[]).map<SearchResult>((row) => ({
      id: `note:${row.id}`,
      type: "note",
      title: row.title,
      subtitle: noteSnippet(row.content),
      href: "/notes",
      date: row.updated_at,
    })),
    ...((jobsRes.data ?? []) as JobRow[]).map<SearchResult>((row) => ({
      id: `job:${row.id}`,
      type: "job",
      title: row.company,
      subtitle: joinSubtitle([row.role_type, row.status]),
      href: "/applications",
      date: row.deadline,
    })),
    ...((hackathonsRes.data ?? []) as HackathonRow[]).map<SearchResult>((row) => ({
      id: `hackathon:${row.id}`,
      type: "hackathon",
      title: row.hackathon_name,
      subtitle: row.status,
      href: "/applications?tab=hackathons",
      date: row.deadline,
    })),
    ...((tracksRes.data ?? []) as TrackRow[]).map<SearchResult>((row) => ({
      id: `track:${row.id}`,
      type: "track",
      title: row.title,
      subtitle: row.status,
      href: `/tracks/${row.id}`,
      date: null,
    })),
  ];

  return NextResponse.json(
    { results: rankResults(results, query) },
    { headers: NO_STORE_HEADERS }
  );
}
