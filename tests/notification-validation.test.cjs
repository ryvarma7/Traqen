const assert = require("node:assert/strict");
const { test } = require("node:test");
const { createLoader } = require("./helpers/load-ts.cjs");

const loadTs = createLoader();
const { pushSubscriptionSchema, unsubscribeSchema, sameOrigin } = loadTs(
  "lib/notifications/validation.ts"
);

const valid = {
  endpoint: "https://fcm.googleapis.com/fcm/send/abc123",
  keys: { p256dh: "BNcRdreALRFXTkOOUHK1EtK2wtaz5Ry4YfYCA_0QTpQtUbVlUls0VJXg7A8u-Ts1XbjhazAkj7I99e8QcYP7DkM", auth: "tBHItJI5svbpez7KI4CCXg" },
  platform: "web",
  userAgent: "Mozilla/5.0",
};

test("pushSubscriptionSchema accepts a valid web subscription", () => {
  assert.equal(pushSubscriptionSchema.safeParse(valid).success, true);
});

test("pushSubscriptionSchema accepts platform and userAgent omitted", () => {
  const { platform, userAgent, ...minimal } = valid;
  assert.equal(pushSubscriptionSchema.safeParse(minimal).success, true);
});

test("pushSubscriptionSchema rejects an http endpoint", () => {
  assert.equal(
    pushSubscriptionSchema.safeParse({ ...valid, endpoint: "http://example.com/x" }).success,
    false
  );
});

test("pushSubscriptionSchema rejects a missing keys object", () => {
  const { keys, ...rest } = valid;
  assert.equal(pushSubscriptionSchema.safeParse(rest).success, false);
});

test("pushSubscriptionSchema rejects empty p256dh or auth", () => {
  assert.equal(
    pushSubscriptionSchema.safeParse({ ...valid, keys: { p256dh: "", auth: "a" } }).success,
    false
  );
  assert.equal(
    pushSubscriptionSchema.safeParse({ ...valid, keys: { p256dh: "p", auth: "" } }).success,
    false
  );
});

test("pushSubscriptionSchema rejects an unknown platform", () => {
  assert.equal(
    pushSubscriptionSchema.safeParse({ ...valid, platform: "android" }).success,
    false
  );
});

test("unsubscribeSchema accepts a url endpoint and rejects junk", () => {
  assert.equal(unsubscribeSchema.safeParse({ endpoint: valid.endpoint }).success, true);
  assert.equal(unsubscribeSchema.safeParse({ endpoint: "not a url" }).success, false);
  assert.equal(unsubscribeSchema.safeParse({}).success, false);
});

test("sameOrigin compares the request Origin header with the request URL", () => {
  const request = new Request("https://traqentrack.vercel.app/api/notifications/subscribe", {
    method: "POST",
    headers: { origin: "https://traqentrack.vercel.app" },
  });
  assert.equal(sameOrigin(request), true);

  const foreign = new Request("https://traqentrack.vercel.app/api/notifications/subscribe", {
    method: "POST",
    headers: { origin: "https://evil.example" },
  });
  assert.equal(sameOrigin(foreign), false);

  const missing = new Request("https://traqentrack.vercel.app/api/notifications/subscribe", {
    method: "POST",
  });
  assert.equal(sameOrigin(missing), false);
});
