import { NextResponse } from "next/server";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { getVerifiedUser } from "@/lib/supabase/auth";
import { NO_STORE_HEADERS, sameOrigin } from "@/lib/notifications/validation";

const snoozePresetSchema = z.enum(["10m", "1h", "tomorrow"]);

const snoozeSchema = z.object({
  dedupeKey: z.string().min(1).max(300),
  preset: snoozePresetSchema,
});

const clearSnoozeSchema = z.object({
  dedupeKey: z.string().min(1).max(300),
});

const PRESET_MS: Record<z.infer<typeof snoozePresetSchema>, number> = {
  "10m": 10 * 60 * 1000,
  "1h": 60 * 60 * 1000,
  tomorrow: 24 * 60 * 60 * 1000,
};

export async function POST(request: Request) {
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

  const parsed = snoozeSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid snooze request." },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  }

  const snoozedUntil = new Date(
    Date.now() + PRESET_MS[parsed.data.preset]
  ).toISOString();
  const { error } = await supabase.from("notification_snoozes").upsert(
    {
      user_id: user.id,
      dedupe_key: parsed.data.dedupeKey,
      snoozed_until: snoozedUntil,
    },
    { onConflict: "user_id,dedupe_key" }
  );
  if (error) {
    console.error("[notifications/snooze] save failed:", error.code);
    return NextResponse.json(
      { error: "Failed to snooze notification." },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }

  return NextResponse.json({ snoozedUntil }, { headers: NO_STORE_HEADERS });
}

export async function DELETE(request: Request) {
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

  const parsed = clearSnoozeSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid snooze request." },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  }

  const { error } = await supabase
    .from("notification_snoozes")
    .delete()
    .eq("user_id", user.id)
    .eq("dedupe_key", parsed.data.dedupeKey);
  if (error) {
    console.error("[notifications/snooze] delete failed:", error.code);
    return NextResponse.json(
      { error: "Failed to clear notification snooze." },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }

  return NextResponse.json({ ok: true }, { headers: NO_STORE_HEADERS });
}
