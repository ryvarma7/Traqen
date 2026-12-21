import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { getVerifiedUser } from "@/lib/supabase/auth";
import { readProfile } from "@/lib/supabase/profile";
import { googleAvatarUrl } from "@/lib/profile-avatar";
import { getSiteUrl } from "@/lib/site-url";

/** Signed-in user's own display profile. RLS scopes the read to auth.uid(). */
export async function GET(request: Request) {
  const supabase = await createClient();

  const {
    data: { user },
    error: userError,
  } = await getVerifiedUser(supabase);

  if (userError || !user) {
    return NextResponse.json({ error: "Your session has expired. Please sign in again." }, {
      status: 401, headers: { "Cache-Control": "private, no-store" },
    });
  }

  const { data, error } = await readProfile(supabase, user.id);

  if (error) {
    return NextResponse.json({ error: "We couldn't load your profile. Please try again." }, {
      status: 500, headers: { "Cache-Control": "private, no-store" },
    });
  }

  if (!data) {
    return NextResponse.json({ error: "Profile is unavailable. Please try again." }, {
      status: 503, headers: { "Cache-Control": "private, no-store" },
    });
  }

  const { data: tokenRow } = await supabase
    .from("profiles")
    .select("calendar_token")
    .eq("id", user.id)
    .maybeSingle();

  const calendarToken = (tokenRow as { calendar_token?: string | null } | null)?.calendar_token;
  let calendarUrl: string | null = null;
  if (typeof calendarToken === "string" && calendarToken) {
    try {
      calendarUrl = `${getSiteUrl(new URL(request.url).origin)}/api/calendar/ics/${calendarToken}`;
    } catch {
      calendarUrl = null;
    }
  }

  return NextResponse.json({
    username: data.username,
    avatar: googleAvatarUrl((user.user_metadata as Record<string, unknown> | null) ?? null)
      ? "/api/profile/avatar"
      : null,
    calendarUrl,
  }, { headers: { "Cache-Control": "private, no-store" } });
}
