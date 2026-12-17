import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { getVerifiedUser } from "@/lib/supabase/auth";
import { todayISO } from "@/lib/dates";
import { buildPushPayload, sendPushToSubscription } from "@/lib/notifications/web-push";
import { NO_STORE_HEADERS, sameOrigin } from "@/lib/notifications/validation";
import type { NotificationDraft } from "@/lib/notifications/types";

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

  const { data: subscriptions, error: readError } = await supabase
    .from("push_subscriptions")
    .select("id, endpoint, p256dh, auth")
    .eq("user_id", user.id);
  if (readError) {
    console.error("[notifications/test] subscription read failed:", readError.code);
    return NextResponse.json(
      { error: "Failed to load notification subscriptions." },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
  if (!subscriptions || subscriptions.length === 0) {
    return NextResponse.json(
      { error: "Enable notifications on this device first." },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  }

  const draft: NotificationDraft = {
    dedupeKey: `test:${crypto.randomUUID()}`,
    type: "task.due",
    title: "Traqen test",
    body: "Notifications are working on this device.",
    url: "/",
    tag: "traqen-test",
    scheduledDate: todayISO(),
  };
  const payload = buildPushPayload(draft);

  let sent = 0;
  let retryable = 0;
  for (const sub of subscriptions) {
    const result = await sendPushToSubscription(sub, payload);
    if (result === "sent") sent += 1;
    else if (result === "gone") {
      await supabase.from("push_subscriptions").delete().eq("id", sub.id);
    } else if (result === "retry") retryable += 1;
  }

  if (sent === 0 && retryable > 0) {
    return NextResponse.json(
      { error: "Push service did not accept the test notification. Please try again." },
      { status: 502, headers: NO_STORE_HEADERS }
    );
  }
  if (sent === 0) {
    return NextResponse.json(
      { error: "Notification subscription is no longer valid. Turn notifications off and on again." },
      { status: 502, headers: NO_STORE_HEADERS }
    );
  }

  return NextResponse.json({ sent }, { headers: NO_STORE_HEADERS });
}
