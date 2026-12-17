const assert = require("node:assert/strict");
const { test } = require("node:test");
const { createLoader } = require("./helpers/load-ts.cjs");

const loadTs = createLoader();
const { urlBase64ToUint8Array, detectPlatform, pushSupport } = loadTs(
  "lib/notifications/client.ts"
);

test("urlBase64ToUint8Array decodes standard base64", () => {
  // "hello" -> aGVsbG8=
  assert.deepEqual(Array.from(urlBase64ToUint8Array("aGVsbG8=")), [104, 101, 108, 108, 111]);
});

test("urlBase64ToUint8Array tolerates url-safe characters and missing padding", () => {
  // 0xfb 0xff 0xfe encodes as "+//+" in base64, "-__-" in base64url.
  assert.deepEqual(Array.from(urlBase64ToUint8Array("-__-")), [0xfb, 0xff, 0xfe]);
});

test("urlBase64ToUint8Array decodes a 65-byte uncompressed P-256 key", () => {
  const bytes = new Uint8Array(new ArrayBuffer(65));
  for (let i = 0; i < bytes.length; i++) bytes[i] = i;
  const b64 = Buffer.from(bytes).toString("base64url");
  const decoded = urlBase64ToUint8Array(b64);
  assert.equal(decoded.length, 65);
  assert.deepEqual(Array.from(decoded), Array.from(bytes));
});

test("detectPlatform returns twa in standalone display mode", () => {
  const previous = globalThis.matchMedia;
  globalThis.matchMedia = () => ({ matches: true });
  try {
    assert.equal(detectPlatform(), "twa");
  } finally {
    if (previous === undefined) delete globalThis.matchMedia;
    else globalThis.matchMedia = previous;
  }
});

test("detectPlatform returns twa for an android-app referrer", () => {
  const previous = globalThis.matchMedia;
  globalThis.matchMedia = () => ({ matches: false });
  const doc = { referrer: "android-app://app.traqen.twa/" };
  const previousDocument = globalThis.document;
  globalThis.document = doc;
  try {
    assert.equal(detectPlatform(), "twa");
  } finally {
    if (previous === undefined) delete globalThis.matchMedia;
    else globalThis.matchMedia = previous;
    if (previousDocument === undefined) delete globalThis.document;
    else globalThis.document = previousDocument;
  }
});

test("detectPlatform returns web in an ordinary browser tab", () => {
  const previous = globalThis.matchMedia;
  globalThis.matchMedia = () => ({ matches: false });
  const previousDocument = globalThis.document;
  globalThis.document = { referrer: "https://traqentrack.vercel.app/tasks" };
  try {
    assert.equal(detectPlatform(), "web");
  } finally {
    if (previous === undefined) delete globalThis.matchMedia;
    else globalThis.matchMedia = previous;
    if (previousDocument === undefined) delete globalThis.document;
    else globalThis.document = previousDocument;
  }
});

test("pushSupport reports unsupported when the push APIs are missing", () => {
  const saved = {
    sw: Object.getOwnPropertyDescriptor(globalThis, "navigator"),
    key: process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY,
  };
  Object.defineProperty(globalThis, "navigator", {
    value: {},
    configurable: true,
    writable: true,
  });
  try {
    assert.equal(pushSupport(), "unsupported");
  } finally {
    if (saved.sw) Object.defineProperty(globalThis, "navigator", saved.sw);
    else delete globalThis.navigator;
    if (saved.key === undefined) delete process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
    else process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY = saved.key;
  }
});

const { pushUiStatus } = loadTs("lib/notifications/client.ts");

test("pushUiStatus reports blocked whenever permission is denied, even with a stale subscription", () => {
  assert.deepEqual(pushUiStatus("denied", true, true), { active: false, blocked: true });
  assert.deepEqual(pushUiStatus("denied", false, true), { active: false, blocked: true });
});

test("pushUiStatus is active only when granted and subscribed and enabled", () => {
  assert.deepEqual(pushUiStatus("granted", true, true), { active: true, blocked: false });
  assert.deepEqual(pushUiStatus("granted", true, false), { active: false, blocked: false });
  assert.deepEqual(pushUiStatus("granted", false, true), { active: false, blocked: false });
  assert.deepEqual(pushUiStatus("default", false, true), { active: false, blocked: false });
});
