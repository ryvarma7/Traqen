const assert = require("node:assert/strict");
const { test } = require("node:test");
const fs = require("node:fs");
const path = require("node:path");
const Module = require("node:module");
const ts = require("typescript");

const root = path.resolve(__dirname, "..");

function loadGemini() {
  const filename = path.resolve(root, "lib/gemini.ts");
  const source = fs.readFileSync(filename, "utf8");
  const code = ts.transpileModule(source, {
    compilerOptions: {
      target: ts.ScriptTarget.ES2020,
      module: ts.ModuleKind.CommonJS,
      esModuleInterop: true,
    },
    fileName: filename,
  }).outputText;

  const mod = new Module(filename, module);
  mod.filename = filename;
  mod.paths = Module._nodeModulePaths(path.dirname(filename));
  mod._compile(code, filename);
  return mod.exports;
}

const { GeminiRequestError, generateGeminiText, buildGeminiRequestBody } =
  loadGemini();

function configureEnvironment() {
  process.env.GEMINI_API_KEY = "test-key";
  process.env.GEMINI_MODEL = "gemini-3.5-flash-lite";
  delete process.env.GEMINI_BASE_URL;
  delete process.env.GEMINI_THINKING_LEVEL;
}

test("Gemini client rejects a MAX_TOKENS-truncated answer instead of returning partial JSON", async () => {
  configureEnvironment();
  const originalFetch = global.fetch;
  let calls = 0;

  global.fetch = async (url, init) => {
    calls += 1;
    assert.equal(
      url,
      "https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent"
    );
    assert.equal(init.headers["x-goog-api-key"], "test-key");
    const body = JSON.parse(init.body);
    assert.equal(body.generationConfig.maxOutputTokens, 65536);
    assert.equal(body.generationConfig.responseMimeType, "application/json");
    assert.deepEqual(body.generationConfig.thinkingConfig, {
      thinkingLevel: "HIGH",
    });
    assert.equal(body.temperature, undefined);
    assert.equal(body.top_p, undefined);
    assert.equal(body.systemInstruction.parts[0].text, "contract");
    assert.equal(body.contents.length, 1);
    assert.equal(body.contents[0].role, "user");
    assert.equal(body.contents[0].parts[0].text, "planner prompt");
    return {
      ok: true,
      status: 200,
      json: async () => ({
        candidates: [
          {
            content: {
              parts: [
                { text: "planning the curriculum", thought: true },
                { text: '{"track_title":"cut off' },
              ],
            },
            finishReason: "MAX_TOKENS",
          },
        ],
      }),
    };
  };

  try {
    await assert.rejects(
      generateGeminiText("planner prompt", {
        system: "contract",
        timeoutMs: 1000,
      }),
      (error) =>
        error instanceof GeminiRequestError && error.code === "incomplete"
    );
    assert.equal(calls, 1);
  } finally {
    global.fetch = originalFetch;
  }
});

test("Gemini client classifies an empty finished answer as incomplete", async () => {
  configureEnvironment();
  const originalFetch = global.fetch;

  global.fetch = async () => ({
    ok: true,
    status: 200,
    json: async () => ({
      candidates: [
        { content: { parts: [{ text: "", thought: true }] }, finishReason: "STOP" },
      ],
    }),
  });

  try {
    await assert.rejects(
      generateGeminiText("planner prompt", { timeoutMs: 1000 }),
      (error) =>
        error instanceof GeminiRequestError && error.code === "incomplete"
    );
  } finally {
    global.fetch = originalFetch;
  }
});

test("Gemini client joins visible parts and skips thought parts", async () => {
  configureEnvironment();
  const originalFetch = global.fetch;

  global.fetch = async () => ({
    ok: true,
    status: 200,
    json: async () => ({
      candidates: [
        {
          content: {
            parts: [
              { text: "thinking...", thought: true },
              { text: '{"step":' },
              { text: "1}" },
            ],
          },
          finishReason: "STOP",
        },
      ],
      usageMetadata: { candidatesTokenCount: 512, thoughtsTokenCount: 256 },
    }),
  });

  try {
    assert.equal(
      await generateGeminiText("planner prompt", { timeoutMs: 1000 }),
      '{"step":1}'
    );
  } finally {
    global.fetch = originalFetch;
  }
});

test("Gemini client reads the thinking level from the environment", async () => {
  configureEnvironment();
  process.env.GEMINI_THINKING_LEVEL = "low";
  const originalFetch = global.fetch;

  global.fetch = async (_url, init) => {
    const body = JSON.parse(init.body);
    assert.deepEqual(body.generationConfig.thinkingConfig, {
      thinkingLevel: "LOW",
    });
    return {
      ok: true,
      status: 200,
      json: async () => ({
        candidates: [
          { content: { parts: [{ text: '{"ok":true}' }] }, finishReason: "STOP" },
        ],
      }),
    };
  };

  try {
    assert.equal(
      await generateGeminiText("planner prompt", { timeoutMs: 1000 }),
      '{"ok":true}'
    );
  } finally {
    global.fetch = originalFetch;
    delete process.env.GEMINI_THINKING_LEVEL;
  }
});

test("Gemini client retries without the thinking config when it is rejected", async () => {
  configureEnvironment();
  const originalFetch = global.fetch;
  let calls = 0;

  global.fetch = async (_url, init) => {
    calls += 1;
    if (calls === 1) {
      return {
        ok: false,
        status: 400,
        text: async () =>
          JSON.stringify({ error: { message: "thinkingConfig is not supported" } }),
        json: async () => ({}),
      };
    }
    const body = JSON.parse(init.body);
    assert.equal(body.generationConfig.thinkingConfig, undefined);
    assert.equal(body.generationConfig.responseMimeType, "application/json");
    return {
      ok: true,
      status: 200,
      json: async () => ({
        candidates: [
          { content: { parts: [{ text: '{"ok":true}' }] }, finishReason: "STOP" },
        ],
      }),
    };
  };

  try {
    assert.equal(
      await generateGeminiText("planner prompt", { timeoutMs: 5000 }),
      '{"ok":true}'
    );
    assert.equal(calls, 2);
  } finally {
    global.fetch = originalFetch;
  }
});

test("Gemini client retries without the JSON mime type when it is rejected", async () => {
  configureEnvironment();
  const originalFetch = global.fetch;
  let calls = 0;

  global.fetch = async (_url, init) => {
    calls += 1;
    if (calls === 1) {
      return {
        ok: false,
        status: 400,
        text: async () =>
          JSON.stringify({ error: { message: "responseMimeType application/json is not supported" } }),
        json: async () => ({}),
      };
    }
    const body = JSON.parse(init.body);
    assert.equal(body.generationConfig.responseMimeType, undefined);
    return {
      ok: true,
      status: 200,
      json: async () => ({
        candidates: [
          { content: { parts: [{ text: '{"ok":true}' }] }, finishReason: "STOP" },
        ],
      }),
    };
  };

  try {
    assert.equal(
      await generateGeminiText("planner prompt", { timeoutMs: 5000 }),
      '{"ok":true}'
    );
    assert.equal(calls, 2);
  } finally {
    global.fetch = originalFetch;
  }
});

test("Gemini client honours a custom base url", async () => {
  configureEnvironment();
  process.env.GEMINI_BASE_URL = "http://localhost:8000/v1beta/";
  const originalFetch = global.fetch;

  global.fetch = async (url) => {
    assert.equal(
      url,
      "http://localhost:8000/v1beta/models/gemini-3.5-flash-lite:generateContent"
    );
    return {
      ok: true,
      status: 200,
      json: async () => ({
        candidates: [
          { content: { parts: [{ text: '{"ok":true}' }] }, finishReason: "STOP" },
        ],
      }),
    };
  };

  try {
    assert.equal(
      await generateGeminiText("planner prompt", { timeoutMs: 1000 }),
      '{"ok":true}'
    );
  } finally {
    global.fetch = originalFetch;
    configureEnvironment();
  }
});

test("Gemini client treats a rejected key as a configuration error without retrying", async () => {
  configureEnvironment();
  const originalFetch = global.fetch;
  let calls = 0;

  global.fetch = async () => {
    calls += 1;
    return { ok: false, status: 403, json: async () => ({}) };
  };

  try {
    await assert.rejects(
      generateGeminiText("planner prompt", { timeoutMs: 1000 }),
      (error) =>
        error instanceof GeminiRequestError && error.code === "configuration"
    );
    assert.equal(calls, 1);
  } finally {
    global.fetch = originalFetch;
  }
});

test("Gemini client retries server errors and succeeds on a later attempt", async () => {
  configureEnvironment();
  const originalFetch = global.fetch;
  let calls = 0;

  global.fetch = async () => {
    calls += 1;
    if (calls === 1) return { ok: false, status: 503, json: async () => ({}) };
    return {
      ok: true,
      status: 200,
      json: async () => ({
        candidates: [
          { content: { parts: [{ text: '{"ok":true}' }] }, finishReason: "STOP" },
        ],
      }),
    };
  };

  try {
    assert.equal(
      await generateGeminiText("planner prompt", { timeoutMs: 5000 }),
      '{"ok":true}'
    );
    assert.equal(calls, 2);
  } finally {
    global.fetch = originalFetch;
  }
});

test("Gemini client requires an API key and a model id", async () => {
  const originalKey = process.env.GEMINI_API_KEY;
  const originalModel = process.env.GEMINI_MODEL;
  const originalFetch = global.fetch;
  let calls = 0;
  global.fetch = async () => {
    calls += 1;
    return { ok: false, status: 500, json: async () => ({}) };
  };

  try {
    delete process.env.GEMINI_API_KEY;
    await assert.rejects(
      generateGeminiText("planner prompt", { timeoutMs: 1000 }),
      (error) =>
        error instanceof GeminiRequestError && error.code === "configuration"
    );

    process.env.GEMINI_API_KEY = "test-key";
    delete process.env.GEMINI_MODEL;
    await assert.rejects(
      generateGeminiText("planner prompt", { timeoutMs: 1000 }),
      (error) =>
        error instanceof GeminiRequestError && error.code === "configuration"
    );
    assert.equal(calls, 0);
  } finally {
    global.fetch = originalFetch;
    if (originalKey === undefined) delete process.env.GEMINI_API_KEY;
    else process.env.GEMINI_API_KEY = originalKey;
    if (originalModel === undefined) delete process.env.GEMINI_MODEL;
    else process.env.GEMINI_MODEL = originalModel;
  }
});

test("the request body carries the thinking level and JSON mime type", () => {
  const body = buildGeminiRequestBody(
    [
      { role: "system", content: "contract" },
      { role: "user", content: "hi" },
    ],
    { thinkingLevel: "HIGH" }
  );
  assert.deepEqual(body.generationConfig, {
    maxOutputTokens: 65536,
    responseMimeType: "application/json",
    thinkingConfig: { thinkingLevel: "HIGH" },
  });
  assert.deepEqual(body.systemInstruction, { parts: [{ text: "contract" }] });
  assert.deepEqual(body.contents, [{ role: "user", parts: [{ text: "hi" }] }]);
});

test("Gemini client honours Retry-After seconds on a 429 response", async () => {
  configureEnvironment();
  const originalFetch = global.fetch;
  const originalNow = Date.now;
  let calls = 0;
  let sleeps = [];
  const originalSetTimeout = global.setTimeout;
  // Shorten real waits (including the request's abort timer) so the test is
  // fast; record the delay the retry asked for.
  global.setTimeout = (fn, ms) => {
    // Skip the abort timer; run every backoff immediately and record it.
    if (ms === 5000) return 0;
    sleeps.push(ms);
    return originalSetTimeout(fn, 0);
  };

  global.fetch = async () => {
    calls += 1;
    if (calls === 1) {
      return {
        ok: false,
        status: 429,
        headers: { get: (name) => (name.toLowerCase() === "retry-after" ? "3" : null) },
        json: async () => ({}),
      };
    }
    return {
      ok: true,
      status: 200,
      json: async () => ({
        candidates: [
          { content: { parts: [{ text: '{"ok":true}' }] }, finishReason: "STOP" },
        ],
      }),
    };
  };

  try {
    assert.equal(await generateGeminiText("planner prompt", { timeoutMs: 5000 }), '{"ok":true}');
    assert.equal(calls, 2);
    assert.ok(sleeps.includes(3000), `expected a 3000ms backoff, saw ${JSON.stringify(sleeps)}`);
  } finally {
    global.fetch = originalFetch;
    global.setTimeout = originalSetTimeout;
    Date.now = originalNow;
  }
});

test("Gemini client caps an absurd Retry-After rather than waiting past its timeout", async () => {
  configureEnvironment();
  const originalFetch = global.fetch;
  const delays = [];
  const originalSetTimeout = global.setTimeout;
  global.setTimeout = (fn, ms) => {
    if (ms === 30000) return 0;
    delays.push(ms);
    return originalSetTimeout(fn, 0);
  };
  let calls = 0;

  global.fetch = async () => {
    calls += 1;
    if (calls === 1) {
      return {
        ok: false,
        status: 429,
        headers: { get: () => "3600" },
        json: async () => ({}),
      };
    }
    return {
      ok: true,
      status: 200,
      json: async () => ({
        candidates: [
          { content: { parts: [{ text: '{"ok":true}' }] }, finishReason: "STOP" },
        ],
      }),
    };
  };

  try {
    assert.equal(await generateGeminiText("planner prompt", { timeoutMs: 30000 }), '{"ok":true}');
    assert.ok(delays.some((ms) => ms > 0 && ms <= 10000), `expected capped delay, saw ${JSON.stringify(delays)}`);
  } finally {
    global.fetch = originalFetch;
    global.setTimeout = originalSetTimeout;
  }
});
