import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { getVerifiedUser } from "@/lib/supabase/auth";
import { NO_STORE_HEADERS, pushSubscriptionSchema, sameOrigin } from "@/lib/notifications/validation";

/** The service worker re-registers a rotated subscription. Called from the
 *  worker with the page's session cookie; if the session is gone there is
 *  nothing to update, so the worker's request is acknowledged with 204. */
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
    return new NextResponse(null, { status: 204, headers: NO_STORE_HEADERS });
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

  const raw = body as { oldEndpoint?: unknown; subscription?: unknown } | null;
  const parsed = pushSubscriptionSchema.safeParse(raw?.subscription);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid push subscription." },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  }

  const oldEndpoint =
    typeof raw?.oldEndpoint === "string" && raw.oldEndpoint.length <= 2048
      ? raw.oldEndpoint
      : null;

  if (oldEndpoint && oldEndpoint !== parsed.data.endpoint) {
    const { error: deleteError } = await supabase
      .from("push_subscriptions")
      .delete()
      .eq("endpoint", oldEndpoint);
    if (deleteError) {
      console.error("[notifications/resubscribe] delete failed:", deleteError.code);
    }
  }

  const { endpoint, keys, platform } = parsed.data;
  const { error } = await supabase.rpc("register_push_subscription", {
    p_endpoint: endpoint,
    p_p256dh: keys.p256dh,
    p_auth: keys.auth,
    p_platform: platform ?? "web",
    p_user_agent: parsed.data.userAgent ?? request.headers.get("user-agent") ?? "",
  });
  if (error) {
    console.error("[notifications/resubscribe] register failed:", error.code);
    return NextResponse.json(
      { error: "Failed to save notification subscription." },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }

  return NextResponse.json({ ok: true }, { headers: NO_STORE_HEADERS });
}
