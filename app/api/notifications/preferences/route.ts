import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { getVerifiedUser } from "@/lib/supabase/auth";
import { notificationPreferencesSchema, normalizePreferences } from "@/lib/notifications/preferences";
import { NO_STORE_HEADERS, sameOrigin } from "@/lib/notifications/validation";

export async function GET() {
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

  const { data, error } = await supabase
    .from("notification_preferences")
    .select("*")
    .eq("user_id", user.id)
    .maybeSingle();
  if (error) {
    console.error("[notifications/preferences] read failed:", error.code);
    return NextResponse.json(
      { error: "Failed to load notification preferences." },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }

  return NextResponse.json(normalizePreferences(data), { headers: NO_STORE_HEADERS });
}

export async function PUT(request: Request) {
  if (!sameOrigin(request)) {
    return NextResponse.json(
      { error: "We couldn't process that request. Please try again." },
      { status: 403, headers: NO_STORE_HEADERS }
    );
  }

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

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: "We couldn't process that request. Please try again." },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  }

  const parsed = notificationPreferencesSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid notification preferences." },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  }

  const { error } = await supabase
    .from("notification_preferences")
    .upsert(
      { user_id: user.id, ...parsed.data, updated_at: new Date().toISOString() },
      { onConflict: "user_id" }
    );
  if (error) {
    console.error("[notifications/preferences] save failed:", error.code);
    return NextResponse.json(
      { error: "Failed to save notification preferences." },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }

  return NextResponse.json(normalizePreferences(parsed.data), {
    headers: NO_STORE_HEADERS,
  });
}
