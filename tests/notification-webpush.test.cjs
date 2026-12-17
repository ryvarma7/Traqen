const assert = require("node:assert/strict");
const { test } = require("node:test");
const { createLoader } = require("./helpers/load-ts.cjs");

const loadTs = createLoader();
const { buildPushPayload, classifyPushError, sendPushToSubscription } = loadTs(
  "lib/notifications/web-push.ts"
);

const draft = {
  dedupeKey: "task.due:t1:2026-12-18",
  type: "task.due",
  title: "Task due today",
  body: "Submit report",
  url: "/tasks",
  tag: "task.due:t1:2026-12-18",
  scheduledDate: "2026-12-18",
};

test("buildPushPayload maps a draft to the push payload shape", () => {
  assert.deepEqual(buildPushPayload(draft), {
    id: "task.due:t1:2026-12-18",
    type: "task.due",
    title: "Task due today",
    body: "Submit report",
    url: "/tasks",
    tag: "task.due:t1:2026-12-18",
    icon: "/icon-192.png",
    badge: "/icon-96.png",
  });
});

test("payload stays under 2 KB even with a 500-char title", () => {
  const payload = buildPushPayload({ ...draft, title: "x".repeat(500), body: "y".repeat(500) });
  assert.ok(Buffer.byteLength(JSON.stringify(payload), "utf8") < 2048);
});

test("classifyPushError maps status codes to gone / retry / drop", () => {
  assert.equal(classifyPushError(404), "gone");
  assert.equal(classifyPushError(410), "gone");
  assert.equal(classifyPushError(500), "retry");
  assert.equal(classifyPushError(503), "retry");
  assert.equal(classifyPushError(429), "retry");
  assert.equal(classifyPushError(undefined), "retry");
  assert.equal(classifyPushError(400), "drop");
  assert.equal(classifyPushError(403), "drop");
});

test("sendPushToSubscription with missing VAPID env returns retry without throwing", async () => {
  const saved = {
    pub: process.env.VAPID_PUBLIC_KEY,
    priv: process.env.VAPID_PRIVATE_KEY,
    subj: process.env.VAPID_SUBJECT,
  };
  delete process.env.VAPID_PUBLIC_KEY;
  delete process.env.VAPID_PRIVATE_KEY;
  delete process.env.VAPID_SUBJECT;
  try {
    const result = await sendPushToSubscription(
      { id: "s1", endpoint: "https://push.example/x", p256dh: "k", auth: "a" },
      buildPushPayload(draft)
    );
    assert.equal(result, "retry");
  } finally {
    if (saved.pub !== undefined) process.env.VAPID_PUBLIC_KEY = saved.pub;
    if (saved.priv !== undefined) process.env.VAPID_PRIVATE_KEY = saved.priv;
    if (saved.subj !== undefined) process.env.VAPID_SUBJECT = saved.subj;
  }
});

const { shouldReleaseClaim } = loadTs("lib/notifications/web-push.ts");

test("shouldReleaseClaim keeps the delivery row when drop was returned", () => {
  assert.equal(shouldReleaseClaim(["drop"]), false);
  assert.equal(shouldReleaseClaim(["sent", "drop"]), false);
});

test("shouldReleaseClaim releases the claim when only retry or gone failed", () => {
  assert.equal(shouldReleaseClaim(["retry"]), true);
  assert.equal(shouldReleaseClaim(["gone"]), true);
  assert.equal(shouldReleaseClaim(["retry", "gone"]), true);
});

test("shouldReleaseClaim keeps the row when at least one send succeeded", () => {
  assert.equal(shouldReleaseClaim(["sent"]), false);
  assert.equal(shouldReleaseClaim(["sent", "retry"]), false);
});
