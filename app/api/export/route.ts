import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { getVerifiedUser } from "@/lib/supabase/auth";
import { serializeCsv } from "@/lib/csv";
import { stripIdentifiers } from "@/lib/export";

const NO_STORE = { "Cache-Control": "private, no-store" };

const EXPORT_TYPES = ["jobs", "hackathons", "tasks", "notes", "tracks", "all"] as const;
type ExportType = (typeof EXPORT_TYPES)[number];

const JOB_COLUMNS = [
  "company",
  "role_type",
  "status",
  "stage_detail",
  "priority",
  "location_mode",
  "start_date",
  "end_date",
  "deadline",
  "applied_date",
  "follow_up_date",
  "application_link",
  "source",
  "contact_person",
  "salary_range",
  "next_action",
  "resume_version",
  "job_description",
  "interviews",
  "notes",
  "created_at",
  "updated_at",
] as const;

const HACKATHON_COLUMNS = [
  "hackathon_name",
  "organizing_company",
  "type",
  "purpose",
  "theme_track",
  "track_details",
  "mode",
  "team_size",
  "team_members",
  "status",
  "round_detail",
  "priority",
  "start_date",
  "end_date",
  "deadline",
  "applied_date",
  "follow_up_date",
  "application_link",
  "source",
  "result_rank",
  "project_link",
  "submission_checklist",
  "notes",
  "created_at",
  "updated_at",
] as const;

const TASK_COLUMNS = [
  "title",
  "description",
  "notes",
  "status",
  "priority",
  "due_date",
  "category",
  "related_type",
  "related_name",
  "created_at",
  "updated_at",
] as const;

const NOTE_COLUMNS = [
  "title",
  "content",
  "pinned",
  "color",
  "private",
  "created_at",
  "updated_at",
] as const;

const TRACK_COLUMNS = [
  "title",
  "description",
  "start_date",
  "end_date",
  "status",
  "created_at",
  "updated_at",
] as const;

/** Supabase returns jsonb columns as objects; CSV cells want text. */
function flattenRows(
  rows: Record<string, unknown>[],
  columns: readonly string[]
): Record<string, unknown>[] {
  return rows.map((row) => {
    const out: Record<string, unknown> = {};
    for (const column of columns) {
      const value = row[column];
      out[column] =
        value !== null && typeof value === "object"
          ? JSON.stringify(stripIdentifiers(value))
          : value;
    }
    return out;
  });
}

function csvResponse(filename: string, headers: string[], rows: Record<string, unknown>[]) {
  const body = serializeCsv(headers, rows);
  return new NextResponse(body, {
    status: 200,
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${filename}"`,
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}

/** Signed-in user's data export. RLS scopes every read to auth.uid().
 *  `?type=` picks one section as CSV; `all` returns a lossless JSON bundle. */
export async function GET(request: Request) {
  const supabase = await createClient();
  const {
    data: { user },
    error: userError,
  } = await getVerifiedUser(supabase);
  if (userError || !user) {
    return NextResponse.json(
      { error: "Your session has expired. Please sign in again." },
      { status: 401, headers: NO_STORE }
    );
  }

  const url = new URL(request.url);
  const rawType = url.searchParams.get("type") ?? "all";
  if (!(EXPORT_TYPES as readonly string[]).includes(rawType)) {
    return NextResponse.json(
      { error: "Unknown export type." },
      { status: 400, headers: NO_STORE }
    );
  }
  const type = rawType as ExportType;

  if (type === "all") {
    const [jobs, hackathons, tasks, notes, tracks, phases, items] = await Promise.all([
      supabase.from("job_applications").select("*").order("created_at", { ascending: true }),
      supabase.from("hackathons").select("*").order("created_at", { ascending: true }),
      supabase.from("tasks").select("*").order("created_at", { ascending: true }),
      supabase.from("notes").select("*").order("created_at", { ascending: true }),
      supabase.from("learning_tracks").select("*").order("created_at", { ascending: true }),
      supabase.from("track_phases").select("*").order("position", { ascending: true }),
      supabase.from("track_items").select("*").order("position", { ascending: true }),
    ]);

    const failed = [jobs, hackathons, tasks, notes, tracks, phases, items].find((r) => r.error);
    if (failed?.error) {
      return NextResponse.json(
        { error: "Unable to export your data. Please try again." },
        { status: 500, headers: NO_STORE }
      );
    }

    const bundle = {
      app: "Traqen",
      exportedAt: new Date().toISOString(),
      job_applications: stripIdentifiers(jobs.data ?? []),
      hackathons: stripIdentifiers(hackathons.data ?? []),
      tasks: stripIdentifiers(tasks.data ?? []),
      notes: stripIdentifiers(notes.data ?? []),
      learning_tracks: stripIdentifiers(tracks.data ?? []),
      track_phases: stripIdentifiers(phases.data ?? []),
      track_items: stripIdentifiers(items.data ?? []),
    };

    return new NextResponse(JSON.stringify(bundle, null, 2), {
      status: 200,
      headers: {
        "Content-Type": "application/json; charset=utf-8",
        "Content-Disposition": 'attachment; filename="traqen-export.json"',
        "Cache-Control": "private, no-store",
        "X-Content-Type-Options": "nosniff",
      },
    });
  }

  if (type === "jobs") {
    const { data, error } = await supabase
      .from("job_applications")
      .select("*")
      .order("created_at", { ascending: true });
    if (error) {
      return NextResponse.json(
        { error: "Unable to export your data. Please try again." },
        { status: 500, headers: NO_STORE }
      );
    }
    return csvResponse("traqen-jobs.csv", [...JOB_COLUMNS], flattenRows(data ?? [], JOB_COLUMNS));
  }

  if (type === "hackathons") {
    const { data, error } = await supabase
      .from("hackathons")
      .select("*")
      .order("created_at", { ascending: true });
    if (error) {
      return NextResponse.json(
        { error: "Unable to export your data. Please try again." },
        { status: 500, headers: NO_STORE }
      );
    }
    return csvResponse(
      "traqen-hackathons.csv",
      [...HACKATHON_COLUMNS],
      flattenRows(data ?? [], HACKATHON_COLUMNS)
    );
  }

  if (type === "tasks") {
    const { data, error } = await supabase
      .from("tasks")
      .select("*")
      .order("created_at", { ascending: true });
    if (error) {
      return NextResponse.json(
        { error: "Unable to export your data. Please try again." },
        { status: 500, headers: NO_STORE }
      );
    }
    return csvResponse("traqen-tasks.csv", [...TASK_COLUMNS], flattenRows(data ?? [], TASK_COLUMNS));
  }

  if (type === "notes") {
    const { data, error } = await supabase
      .from("notes")
      .select("*")
      .order("created_at", { ascending: true });
    if (error) {
      return NextResponse.json(
        { error: "Unable to export your data. Please try again." },
        { status: 500, headers: NO_STORE }
      );
    }
    return csvResponse("traqen-notes.csv", [...NOTE_COLUMNS], flattenRows(data ?? [], NOTE_COLUMNS));
  }

  const { data, error } = await supabase
    .from("learning_tracks")
    .select("*")
    .order("created_at", { ascending: true });
  if (error) {
    return NextResponse.json(
      { error: "Unable to export your data. Please try again." },
      { status: 500, headers: NO_STORE }
    );
  }
  return csvResponse("traqen-tracks.csv", [...TRACK_COLUMNS], flattenRows(data ?? [], TRACK_COLUMNS));
}
