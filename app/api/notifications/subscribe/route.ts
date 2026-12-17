import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { getVerifiedUser } from "@/lib/supabase/auth";
import {
  NO_STORE_HEADERS,
  pushSubscriptionSchema,
  sameOrigin,
  unsubscribeSchema,
} from "@/lib/notifications/validation";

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

  const parsed = pushSubscriptionSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid push subscription." },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  }

  const { endpoint, keys, platform, userAgent } = parsed.data;
  const { error } = await supabase.rpc("register_push_subscription", {
    p_endpoint: endpoint,
    p_p256dh: keys.p256dh,
    p_auth: keys.auth,
    p_platform: platform ?? "web",
    p_user_agent: userAgent ?? request.headers.get("user-agent") ?? "",
  });
  if (error) {
    console.error("[notifications/subscribe] register failed:", error.code);
    return NextResponse.json(
      { error: "Failed to save notification subscription." },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }

  return NextResponse.json({ ok: true }, { headers: NO_STORE_HEADERS });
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

  const parsed = unsubscribeSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid push subscription." },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  }

  const { error } = await supabase
    .from("push_subscriptions")
    .delete()
    .eq("endpoint", parsed.data.endpoint);
  if (error) {
    console.error("[notifications/subscribe] delete failed:", error.code);
    return NextResponse.json(
      { error: "Failed to remove notification subscription." },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }

  return NextResponse.json({ ok: true }, { headers: NO_STORE_HEADERS });
}
