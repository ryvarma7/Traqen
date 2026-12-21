import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { buildIcs, collectIcsEvents } from "@/lib/ics";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const NOT_FOUND_HEADERS = {
  "Content-Type": "text/plain; charset=utf-8",
  "Cache-Control": "private, no-store",
  "X-Content-Type-Options": "nosniff",
} as const;

function notFound() {
  return new NextResponse("Calendar not found.", { status: 404, headers: NOT_FOUND_HEADERS });
}

/** Unauthenticated capability URL: the UUID token is the only credential, so
 *  it is validated strictly and every query is scoped to the single profile
 *  that owns it. No other user's rows or private fields leave this route. */
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ token: string }> }
) {
  const { token } = await params;
  if (!UUID_RE.test(token)) return notFound();

  const admin = createAdminClient();

  const { data: profile, error: profileError } = await admin
    .from("profiles")
    .select("id")
    .eq("calendar_token", token)
    .maybeSingle();

  if (profileError) {
    return new NextResponse("Calendar is temporarily unavailable.", {
      status: 503,
      headers: NOT_FOUND_HEADERS,
    });
  }
  if (!profile?.id) return notFound();

  const userId = profile.id as string;

  const [tasks, jobs, hackathons, tracks, trackItems] = await Promise.all([
    admin
      .from("tasks")
      .select("id, title, status, due_date")
      .eq("user_id", userId),
    admin
      .from("job_applications")
      .select("id, company, role_type, status, deadline, follow_up_date")
      .eq("user_id", userId),
    admin
      .from("hackathons")
      .select("id, hackathon_name, status, start_date, deadline, follow_up_date")
      .eq("user_id", userId),
    admin
      .from("learning_tracks")
      .select("id, title")
      .eq("user_id", userId),
    admin
      .from("track_items")
      .select("id, track_id, title, status, target_date")
      .eq("user_id", userId),
  ]);

  if (tasks.error || jobs.error || hackathons.error || tracks.error || trackItems.error) {
    return new NextResponse("Calendar is temporarily unavailable.", {
      status: 503,
      headers: NOT_FOUND_HEADERS,
    });
  }

  const events = collectIcsEvents({
    tasks: tasks.data ?? [],
    jobs: jobs.data ?? [],
    hackathons: hackathons.data ?? [],
    tracks: tracks.data ?? [],
    trackItems: trackItems.data ?? [],
  });

  const body = buildIcs({ calendarName: "Traqen", events });

  return new NextResponse(body, {
    status: 200,
    headers: {
      "Content-Type": "text/calendar; charset=utf-8",
      "Content-Disposition": 'inline; filename="traqen.ics"',
      "Cache-Control": "private, max-age=300",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
