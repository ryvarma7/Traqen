import { redirect } from "next/navigation";
import { CalendarView } from "@/components/calendar/calendar-view";
import { buildCalendarEvents, groupByDate } from "@/lib/calendar";
import { RouteView } from "@/components/shell/route-view";
import { createClient } from "@/lib/supabase/server";
import { getVerifiedUser } from "@/lib/supabase/auth";
import { requireAuthData, requireQueryData } from "@/lib/supabase/query";

export const dynamic = "force-dynamic";
export const maxDuration = 240;

export default async function CalendarPage() {
  const supabase = await createClient();

  // Auth check in parallel with the reads; RLS scopes rows to auth.uid().
  const [userRes, tasksRes, jobsRes, hackathonsRes, tracksRes, trackItemsRes] =
    await Promise.all([
      getVerifiedUser(supabase),
      supabase.from("tasks").select("id, title, status, due_date"),
      supabase.from("job_applications").select("id, company, status, deadline, follow_up_date"),
      supabase.from("hackathons").select("id, hackathon_name, status, start_date, deadline, follow_up_date"),
      supabase.from("learning_tracks").select("id, title"),
      supabase.from("track_items").select("id, track_id, title, status, target_date"),
    ]);

  const auth = requireAuthData(userRes, "calendar auth");
  if (!auth.user) redirect("/login");

  const tracks = requireQueryData(tracksRes, "calendar tracks");
  const events = buildCalendarEvents({
    tasks: requireQueryData(tasksRes, "calendar tasks"),
    jobs: requireQueryData(jobsRes, "calendar job applications"),
    hackathons: requireQueryData(hackathonsRes, "calendar hackathons"),
    trackItems: requireQueryData(trackItemsRes, "calendar track items"),
    trackTitles: new Map(tracks.map((t) => [t.id, t.title])),
  });

  return (
    <RouteView>
      <CalendarView eventsByDate={Object.fromEntries(groupByDate(events))} />
    </RouteView>
  );
}
