import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { normalizePreferences } from "@/lib/notifications/preferences";
import {
  collectDueNotifications,
  pickPending,
} from "@/lib/notifications/schedule";
import {
  buildPushPayload,
  sendPushToSubscription,
  shouldReleaseClaim,
} from "@/lib/notifications/web-push";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

const MAX_SENDS_PER_USER = 25;
const PAGE_SIZE = 1000;

function authorized(request: Request): boolean {
  const secret = process.env.CRON_SECRET;
  if (!secret) return false;
  const header = request.headers.get("authorization");
  return header === `Bearer ${secret}`;
}

type SubscriptionRow = {
  id: string;
  user_id: string;
  endpoint: string;
  p256dh: string;
  auth: string;
  failure_count: number | null;
};

async function runDispatch() {
  const admin = createAdminClient();
  const now = new Date();

  // Read every subscription, paginated. Personal-app scale: a few rows.
  const subscriptions: SubscriptionRow[] = [];
  for (let from = 0; ; from += PAGE_SIZE) {
    const { data, error } = await admin
      .from("push_subscriptions")
      .select("id, user_id, endpoint, p256dh, auth, failure_count")
      .range(from, from + PAGE_SIZE - 1);
    if (error) throw new Error("Failed to read push subscriptions.");
    if (!data || data.length === 0) break;
    subscriptions.push(...(data as SubscriptionRow[]));
    if (data.length < PAGE_SIZE) break;
  }

  const byUser = new Map<string, SubscriptionRow[]>();
  for (const sub of subscriptions) {
    const list = byUser.get(sub.user_id) ?? [];
    list.push(sub);
    byUser.set(sub.user_id, list);
  }

  let users = 0;
  let sent = 0;
  let pruned = 0;
  let retried = 0;

  for (const [userId, userSubs] of byUser) {
    users += 1;

    const { data: prefRow } = await admin
      .from("notification_preferences")
      .select("*")
      .eq("user_id", userId)
      .maybeSingle();
    const prefs = normalizePreferences(prefRow);
    if (!prefs.enabled) continue;

    const [tasksRes, appsRes, hacksRes, itemsRes] = await Promise.all([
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
        .select("id, hackathon_name, status, deadline, follow_up_date")
        .eq("user_id", userId),
      admin
        .from("track_items")
        .select("id, track_id, title, status, target_date")
        .eq("user_id", userId),
    ]);

    const drafts = collectDueNotifications({
      tasks: tasksRes.data ?? [],
      applications: appsRes.data ?? [],
      hackathons: hacksRes.data ?? [],
      trackItems: itemsRes.data ?? [],
      prefs,
      now,
    });
    if (drafts.length === 0) continue;

    const keys = drafts.map((draft) => draft.dedupeKey);
    const nowIso = now.toISOString();
    const [{ data: deliveredRows }, { data: snoozeRows }] = await Promise.all([
      admin
        .from("notification_deliveries")
        .select("dedupe_key")
        .eq("user_id", userId)
        .in("dedupe_key", keys),
      admin
        .from("notification_snoozes")
        .select("dedupe_key")
        .eq("user_id", userId)
        .gt("snoozed_until", nowIso),
    ]);
    const deliveredKeys = new Set(
      (deliveredRows ?? []).map((row) => row.dedupe_key as string)
    );
    for (const row of snoozeRows ?? []) {
      deliveredKeys.add(row.dedupe_key as string);
    }
    // Expired snoozes no longer suppress anything; clear them opportunistically.
    await admin
      .from("notification_snoozes")
      .delete()
      .eq("user_id", userId)
      .lte("snoozed_until", nowIso);

    const pending = pickPending(drafts, deliveredKeys).slice(0, MAX_SENDS_PER_USER);

    for (const draft of pending) {
      // Claim before send: a unique (user_id, dedupe_key) row makes
      // concurrent ticks safe. A null result means someone else claimed it.
      const { data: claim } = await admin
        .from("notification_deliveries")
        .upsert(
          { user_id: userId, dedupe_key: draft.dedupeKey },
          { onConflict: "user_id,dedupe_key", ignoreDuplicates: true }
        )
        .select("id")
        .maybeSingle();
      if (!claim) continue;

      const payload = buildPushPayload(draft);
      const results: Array<"sent" | "gone" | "retry" | "drop"> = [];

      for (const sub of userSubs) {
        if (!sub.endpoint) continue;
        const result = await sendPushToSubscription(
          { id: sub.id, endpoint: sub.endpoint, p256dh: sub.p256dh, auth: sub.auth },
          payload
        );
        results.push(result);
        if (result === "sent") {
          sent += 1;
        } else if (result === "gone") {
          await admin.from("push_subscriptions").delete().eq("id", sub.id);
          sub.endpoint = "";
          pruned += 1;
        } else if (result === "retry") {
          retried += 1;
          await admin
            .from("push_subscriptions")
            .update({ failure_count: (sub.failure_count ?? 0) + 1 })
            .eq("id", sub.id);
        } else {
          console.error("[notifications/dispatch] payload rejected with drop");
        }
      }

      if (shouldReleaseClaim(results)) {
        // Nothing reached a device and nothing was permanently rejected:
        // release the claim so the next tick retries.
        await admin
          .from("notification_deliveries")
          .delete()
          .eq("user_id", userId)
          .eq("dedupe_key", draft.dedupeKey);
      }
    }
  }

  return { users, sent, pruned, retried };
}

async function handle(request: Request) {
  if (!authorized(request)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  try {
    const summary = await runDispatch();
    return NextResponse.json(summary, {
      headers: { "Cache-Control": "private, no-store" },
    });
  } catch (error) {
    console.error(
      "[notifications/dispatch] failed:",
      error instanceof Error ? error.message : "unknown error"
    );
    return NextResponse.json(
      { error: "Dispatch failed." },
      { status: 500, headers: { "Cache-Control": "private, no-store" } }
    );
  }
}

export async function POST(request: Request) {
  return handle(request);
}

export async function GET(request: Request) {
  return handle(request);
}
