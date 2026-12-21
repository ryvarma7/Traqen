const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { test } = require("node:test");

const root = path.resolve(__dirname, "..");
const adminSource = fs.readFileSync(path.join(root, "lib/supabase/admin.ts"), "utf8");
const dispatchSource = fs.readFileSync(
  path.join(root, "app/api/notifications/dispatch/route.ts"),
  "utf8"
);

test("admin client reads the service-role key from server env only", () => {
  assert.match(adminSource, /SUPABASE_SERVICE_ROLE_KEY/);
  assert.doesNotMatch(adminSource, /NEXT_PUBLIC_SUPABASE_SERVICE_ROLE_KEY/);
  assert.match(adminSource, /export function createAdminClient/);
  assert.match(adminSource, /persistSession:\s*false/);
  assert.match(adminSource, /autoRefreshToken:\s*false/);
});

test("dispatch route runs on nodejs, is dynamic, and exports POST and GET", () => {
  assert.match(dispatchSource, /export const runtime = "nodejs";/);
  assert.match(dispatchSource, /export const dynamic = "force-dynamic";/);
  assert.match(dispatchSource, /export const maxDuration = 60;/);
  assert.match(dispatchSource, /export async function POST/);
  assert.match(dispatchSource, /export async function GET/);
});

test("dispatch route checks the CRON_SECRET bearer header and returns 401 otherwise", () => {
  assert.match(dispatchSource, /CRON_SECRET/);
  assert.match(dispatchSource, /Bearer /);
  assert.match(dispatchSource, /status:\s*401/);
  assert.match(dispatchSource, /Unauthorized/);
});

test("dispatch route claims deliveries before sending and does not log endpoints", () => {
  assert.match(dispatchSource, /ignoreDuplicates:\s*true/);
  assert.match(dispatchSource, /onConflict:\s*"user_id,dedupe_key"/);
  assert.match(dispatchSource, /sendPushToSubscription/);
  assert.match(dispatchSource, /collectDueNotifications/);
  assert.match(dispatchSource, /pickPending/);
  assert.doesNotMatch(dispatchSource, /console\.(log|error|warn)\([^)]*endpoint/);
});

test("vercel.json schedules the daily safety-net cron", () => {
  const vercel = JSON.parse(fs.readFileSync(path.join(root, "vercel.json"), "utf8"));
  assert.ok(Array.isArray(vercel.crons));
  const cron = vercel.crons.find((c) => c.path === "/api/notifications/dispatch");
  assert.ok(cron, "dispatch cron missing");
  assert.equal(cron.schedule, "0 4 * * *");
});

test(".env.example documents the notification env vars", () => {
  const env = fs.readFileSync(path.join(root, ".env.example"), "utf8");
  for (const key of [
    "NEXT_PUBLIC_VAPID_PUBLIC_KEY",
    "VAPID_PRIVATE_KEY",
    "VAPID_SUBJECT",
    "SUPABASE_SERVICE_ROLE_KEY",
    "CRON_SECRET",
  ]) {
    assert.match(env, new RegExp(`^${key}=`, "m"));
  }
});

const snoozeSource = fs.readFileSync(
  path.join(root, "app/api/notifications/snooze/route.ts"),
  "utf8"
);

test("dispatch route excludes active snoozes and clears expired ones", () => {
  assert.match(dispatchSource, /notification_snoozes/);
  assert.match(dispatchSource, /snoozed_until/);
  assert.match(dispatchSource, /gt\("snoozed_until"/);
  assert.match(dispatchSource, /lte\("snoozed_until"/);
});

test("snooze route is same-origin, authenticated, validates presets and upserts", () => {
  assert.match(snoozeSource, /sameOrigin\(request\)/);
  assert.match(snoozeSource, /getVerifiedUser\(supabase\)/);
  assert.match(snoozeSource, /status:\s*401/);
  assert.match(snoozeSource, /status:\s*403/);
  assert.match(snoozeSource, /status:\s*400/);
  assert.match(snoozeSource, /"10m"/);
  assert.match(snoozeSource, /"1h"/);
  assert.match(snoozeSource, /"tomorrow"/);
  assert.match(snoozeSource, /onConflict:\s*"user_id,dedupe_key"/);
  assert.match(snoozeSource, /NO_STORE_HEADERS/);
  assert.match(snoozeSource, /export async function POST/);
  assert.match(snoozeSource, /export async function DELETE/);
});
