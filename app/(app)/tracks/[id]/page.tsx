import { notFound, redirect } from "next/navigation";
import { TrackDetailView } from "@/components/tracks/track-detail-view";
import { RouteView } from "@/components/shell/route-view";
import { createClient } from "@/lib/supabase/server";
import { getVerifiedUser } from "@/lib/supabase/auth";
import { readOptionalQueryData, requireAuthData, requireQueryData } from "@/lib/supabase/query";

export const dynamic = "force-dynamic";
export const maxDuration = 240;

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export default async function TrackDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  if (!UUID_PATTERN.test(id)) notFound();
  const supabase = await createClient();

  // RLS guarantees these rows belong to the signed-in user.
  const [userRes, trackRes, phasesRes, itemsRes] = await Promise.all([
    getVerifiedUser(supabase),
    supabase
      .from("learning_tracks")
       .select("id, title, description, start_date, end_date, status, created_at")
      .eq("id", id)
      .maybeSingle(),
    supabase
      .from("track_phases")
      .select("id, track_id, position, title, description")
      .eq("track_id", id)
      .order("position"),
    supabase
      .from("track_items")
      .select("id, track_id, phase_id, position, title, description, resource_url, target_date, estimated_minutes, status")
      .eq("track_id", id)
      .order("position"),
  ]);

  const auth = requireAuthData(userRes, "track detail auth");
  if (!auth.user) redirect("/login");
  const track = readOptionalQueryData(trackRes, "track detail");
  if (!track) notFound();
  const phases = requireQueryData(phasesRes, "track detail phases");
  const items = requireQueryData(itemsRes, "track detail items");

  return (
    <RouteView>
      <TrackDetailView
        track={track}
        phases={phases}
        items={items}
      />
    </RouteView>
  );
}
