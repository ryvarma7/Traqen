const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const { test } = require("node:test");

const swSource = fs.readFileSync(path.resolve(__dirname, "..", "public/sw.js"), "utf8");
const ORIGIN = "https://traqentrack.vercel.app";

function loadSw({ clients = [], matchAllThrows = false } = {}) {
  const listeners = new Map();
  const shown = [];
  const opened = [];
  const focused = [];
  const fetched = [];
  const deletedCaches = [];
  let skipWaitingCalled = false;
  let claimCalled = false;

  const sandbox = {
    URL,
    Promise,
    JSON,
    console,
    setTimeout,
    clearTimeout,
    location: { origin: ORIGIN, href: ORIGIN + "/" },
    fetch: (url, init) => {
      fetched.push({ url, init });
      return Promise.resolve({ ok: true, clone: () => ({}) });
    },
    caches: {
      keys: async () => ["traqen-static-v2"],
      delete: async (key) => {
        deletedCaches.push(key);
      },
      open: async () => ({ put: async () => {}, match: async () => undefined }),
      match: async () => undefined,
    },
    Response: { error: () => ({}) },
    registration: {
      showNotification: async (title, options) => {
        shown.push({ title, options });
      },
    },
    clients: {
      matchAll: async () => {
        if (matchAllThrows) throw new Error("boom");
        return clients;
      },
      openWindow: async (url) => {
        opened.push(url);
        return {};
      },
      claim: async () => {
        claimCalled = true;
      },
    },
    skipWaiting: async () => {
      skipWaitingCalled = true;
    },
    addEventListener: (type, handler) => {
      if (!listeners.has(type)) listeners.set(type, []);
      listeners.get(type).push(handler);
    },
  };
  sandbox.self = sandbox;
  vm.createContext(sandbox);
  vm.runInContext(swSource, sandbox, { filename: "public/sw.js" });

  const invoke = async (type, event) => {
    const waiting = [];
    const ev = {
      ...event,
      waitUntil: (promise) => waiting.push(promise),
      respondWith: (promise) => waiting.push(promise),
    };
    for (const handler of listeners.get(type) ?? []) handler(ev);
    await Promise.all(waiting);
  };

  return {
    invoke,
    shown,
    opened,
    focused,
    fetched,
    deletedCaches,
    get skipWaitingCalled() {
      return skipWaitingCalled;
    },
    get claimCalled() {
      return claimCalled;
    },
  };
}

function pushEvent(data) {
  return {
    data: data === undefined ? null : { json: () => (typeof data === "string" ? JSON.parse(data) : data) },
  };
}

test("push shows a notification from a valid payload", async () => {
  const sw = loadSw();
  await sw.invoke("push", pushEvent({
    id: "task.due:t1:2026-12-18",
    type: "task.due",
    title: "Task due today",
    body: "Submit report",
    url: "/tasks",
    tag: "task.due:t1:2026-12-18",
    icon: "/icon-192.png",
    badge: "/icon-96.png",
  }));
  assert.equal(sw.shown.length, 1);
  assert.equal(sw.shown[0].title, "Task due today");
  assert.equal(sw.shown[0].options.body, "Submit report");
  assert.equal(sw.shown[0].options.tag, "task.due:t1:2026-12-18");
  assert.equal(sw.shown[0].options.icon, "/icon-192.png");
  assert.equal(sw.shown[0].options.badge, "/icon-96.png");
  assert.equal(sw.shown[0].options.data.url, "/tasks");
  assert.equal(sw.shown[0].options.renotify, false);
});

test("push with invalid JSON shows the generic fallback and does not throw", async () => {
  const sw = loadSw();
  await sw.invoke("push", pushEvent("{not json"));
  assert.equal(sw.shown.length, 1);
  assert.equal(sw.shown[0].title, "Traqen");
  assert.equal(sw.shown[0].options.body, "You have a new notification.");
  assert.equal(sw.shown[0].options.data.url, "/");
});

test("push with no data shows the fallback", async () => {
  const sw = loadSw();
  await sw.invoke("push", pushEvent(undefined));
  assert.equal(sw.shown.length, 1);
  assert.equal(sw.shown[0].title, "Traqen");
});

test("push with a foreign absolute url sanitizes it to /", async () => {
  const sw = loadSw();
  await sw.invoke("push", pushEvent({
    title: "Hi",
    body: "b",
    url: "https://evil.example/x",
    tag: "t",
  }));
  assert.equal(sw.shown[0].options.data.url, "/");
});

test("push with a protocol-relative url sanitizes it to /", async () => {
  const sw = loadSw();
  await sw.invoke("push", pushEvent({
    title: "Hi",
    body: "b",
    url: "//evil.example/x",
    tag: "t",
  }));
  assert.equal(sw.shown[0].options.data.url, "/");
});

test("notificationclick with a matching open client focuses it", async () => {
  const client = {
    url: ORIGIN + "/tasks",
    focus: async () => {
      focusedFlag = true;
    },
    navigate: async () => {},
  };
  let focusedFlag = false;
  const sw = loadSw({ clients: [client] });
  sw.focused.push("should not be used");
  await sw.invoke("notificationclick", {
    notification: {
      close: () => {},
      data: { url: "/tasks" },
    },
  });
  // The client's own focus was called via the sandbox object.
  const sandboxClient = client;
  assert.equal(focusedFlag, true);
  assert.equal(sw.opened.length, 0);
  void sandboxClient;
});

test("notificationclick with no matching client opens the target window", async () => {
  const sw = loadSw({ clients: [] });
  await sw.invoke("notificationclick", {
    notification: { close: () => {}, data: { url: "/tasks" } },
  });
  assert.deepEqual(sw.opened, [ORIGIN + "/tasks"]);
});

test("notificationclick refuses a foreign url", async () => {
  const sw = loadSw({ clients: [] });
  await sw.invoke("notificationclick", {
    notification: { close: () => {}, data: { url: "https://evil.example/x" } },
  });
  assert.equal(sw.opened.includes("https://evil.example/x"), false);
});

test("notificationclick closes the notification", async () => {
  let closed = false;
  const sw = loadSw();
  await sw.invoke("notificationclick", {
    notification: {
      close: () => {
        closed = true;
      },
      data: { url: "/" },
    },
  });
  assert.equal(closed, true);
});

test("pushsubscriptionchange posts old and new subscriptions to resubscribe", async () => {
  const sw = loadSw();
  const newSub = {
    endpoint: "https://push.example/new",
    toJSON: () => ({ endpoint: "https://push.example/new", keys: { p256dh: "p", auth: "a" } }),
  };
  await sw.invoke("pushsubscriptionchange", {
    oldSubscription: { endpoint: "https://push.example/old" },
    newSubscription: newSub,
  });
  assert.equal(sw.fetched.length, 1);
  assert.equal(sw.fetched[0].url, "/api/notifications/resubscribe");
  assert.equal(sw.fetched[0].init.method, "POST");
  const sent = JSON.parse(sw.fetched[0].init.body);
  assert.equal(sent.oldEndpoint, "https://push.example/old");
  assert.equal(sent.subscription.endpoint, "https://push.example/new");
});

test("install and activate still skipWaiting and claim clients", async () => {
  const sw = loadSw();
  await sw.invoke("install", {});
  await sw.invoke("activate", {});
  assert.equal(sw.skipWaitingCalled, true);
  assert.equal(sw.claimCalled, true);
  assert.deepEqual(sw.deletedCaches, ["traqen-static-v2"]);
});

test("notificationclick focuses without navigating when the open client is already on the target path", async () => {
  let focused = false;
  let navigated = null;
  const client = {
    url: ORIGIN + "/tasks",
    focus: async () => {
      focused = true;
    },
    navigate: async (href) => {
      navigated = href;
    },
  };
  const sw = loadSw({ clients: [client] });
  await sw.invoke("notificationclick", {
    notification: { close: () => {}, data: { url: "/tasks" } },
  });
  assert.equal(focused, true);
  assert.equal(navigated, null);
});

test("notificationclick navigates an open client only when the full target URL differs", async () => {
  let navigated = null;
  const client = {
    url: ORIGIN + "/applications",
    focus: async () => {},
    navigate: async (href) => {
      navigated = href;
    },
  };
  const sw = loadSw({ clients: [client] });
  await sw.invoke("notificationclick", {
    notification: { close: () => {}, data: { url: "/applications?tab=hackathons" } },
  });
  assert.equal(navigated, ORIGIN + "/applications?tab=hackathons");
});

test("push registers snooze action buttons", async () => {
  const sw = loadSw();
  await sw.invoke("push", pushEvent({
    title: "Task overdue",
    body: "Submit report",
    url: "/tasks",
    tag: "task.due:t1:2026-12-17:overdue:2026-12-18",
  }));
  const actions = sw.shown[0].options.actions;
  assert.ok(Array.isArray(actions));
  assert.deepEqual(
    Array.from(actions, (a) => a.action),
    ["snooze-1h", "snooze-tomorrow"]
  );
  assert.equal(
    sw.shown[0].options.data.dedupeKey,
    "task.due:t1:2026-12-17:overdue:2026-12-18"
  );
});

test("notificationclick snooze action posts to the snooze API without opening a window", async () => {
  let closed = false;
  const sw = loadSw({ clients: [] });
  await sw.invoke("notificationclick", {
    action: "snooze-1h",
    notification: {
      close: () => {
        closed = true;
      },
      data: { url: "/tasks", dedupeKey: "task.due:t1:2026-12-17:overdue:2026-12-18" },
    },
  });
  assert.equal(closed, true);
  assert.equal(sw.opened.length, 0);
  assert.equal(sw.fetched.length, 1);
  assert.equal(sw.fetched[0].url, "/api/notifications/snooze");
  assert.equal(sw.fetched[0].init.method, "POST");
  assert.deepEqual(JSON.parse(sw.fetched[0].init.body), {
    dedupeKey: "task.due:t1:2026-12-17:overdue:2026-12-18",
    preset: "1h",
  });
});
