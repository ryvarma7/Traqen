// Mobile/tablet viewport checks across phone and tablet widths.
// Reuses the fixture bundle pipeline from browser.cjs (no new dependency).
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const http = require("node:http");
const { spawn, execFileSync } = require("node:child_process");
const { once } = require("node:events");
const { webpack } = require("next/dist/compiled/webpack/webpack");
const postcss = require("postcss");
const tailwind = require("tailwindcss");
const loadConfig = require("tailwindcss/loadConfig");
const root = path.resolve(__dirname, "../..");
const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function bundle(output) {
  const stubs = path.join(__dirname, "stubs.jsx");
  const alias = {
    "next/link$": stubs,
    "next/navigation$": stubs,
    "next/image$": stubs,
    "sonner$": stubs,
    "@/lib/create-bus$": stubs,
    "@/lib/notes-privacy$": stubs,
    "@/lib/actions/auth$": stubs,
    "next/cache$": stubs,
  };
  for (const name of ["applications", "tasks", "notes", "tracks"]) {
    alias[`@/lib/actions/${name}$`] = stubs;
  }
  alias["@"] = root;
  const compiler = webpack({
    mode: "production",
    devtool: false,
    context: root,
    entry: path.join(__dirname, "fixture.jsx"),
    output: { path: output, filename: "app.js", publicPath: "/" },
    optimization: { minimize: false },
    resolve: { extensions: [".tsx", ".ts", ".jsx", ".js"], alias },
    module: {
      rules: [
        {
          test: /\.[jt]sx?$/,
          exclude: /node_modules/,
          use: {
            loader: path.join(__dirname, "compile-loader.cjs"),
            options: { root },
          },
        },
      ],
    },
  });
  await new Promise((resolve, reject) =>
    compiler.run((error, stats) => {
      compiler.close(() => {});
      if (error || stats.hasErrors()) {
        reject(error || new Error(stats.toString({ all: false, errors: true })));
      } else resolve();
    })
  );
  const css = fs.readFileSync(path.join(root, "app/globals.css"), "utf8");
  const config = loadConfig(path.join(root, "tailwind.config.ts"));
  const result = await postcss([tailwind(config)]).process(css, {
    from: path.join(root, "app/globals.css"),
  });
  fs.writeFileSync(path.join(output, "app.css"), result.css);
}

async function connect(url) {
  const socket = new WebSocket(url);
  await once(socket, "open");
  let id = 0;
  const pending = new Map();
  const errors = [];
  socket.addEventListener("message", ({ data }) => {
    const message = JSON.parse(data);
    if (message.method === "Runtime.exceptionThrown") {
      const d = message.params.exceptionDetails;
      errors.push(d.exception?.description || d.text);
    }
    const handler = pending.get(message.id);
    if (!handler) return;
    pending.delete(message.id);
    clearTimeout(handler.timer);
    if (message.error) handler.reject(new Error(JSON.stringify(message.error)));
    else handler.resolve(message.result);
  });
  socket.addEventListener("close", () => {
    for (const handler of pending.values()) {
      clearTimeout(handler.timer);
      handler.reject(new Error("Browser closed"));
    }
    pending.clear();
  });
  const send = (method, params = {}) =>
    new Promise((resolve, reject) => {
      const current = ++id;
      const timer = setTimeout(() => {
        pending.delete(current);
        reject(new Error(`CDP timeout: ${method}`));
      }, 30000);
      pending.set(current, { resolve, reject, timer });
      socket.send(JSON.stringify({ id: current, method, params }));
    });
  const evaluate = async (expression) => {
    const result = await send("Runtime.evaluate", {
      expression,
      awaitPromise: true,
      returnByValue: true,
    });
    if (result.exceptionDetails) {
      throw new Error(JSON.stringify(result.exceptionDetails));
    }
    return result.result.value;
  };
  await send("Runtime.enable");
  await send("Page.enable");
  return { send, evaluate, errors, close: () => socket.close() };
}

const VIEWPORTS = [
  { name: "320", width: 320, height: 568, mobile: true },
  { name: "360", width: 360, height: 740, mobile: true },
  { name: "375", width: 375, height: 812, mobile: true },
  { name: "390", width: 390, height: 844, mobile: true },
  { name: "414", width: 414, height: 896, mobile: true },
  { name: "768", width: 768, height: 1024, mobile: false },
  { name: "820", width: 820, height: 1180, mobile: false },
  { name: "1024", width: 1024, height: 768, mobile: false },
];

const SECTIONS = [
  "shell-full",
  "applications",
  "tasks",
  "notes",
  "calendar",
  "tracks",
  "track-detail",
  "hub",
];

async function main() {
  const base = process.env.PERF_TEMP_DIR || os.tmpdir();
  const output = fs.mkdtempSync(path.join(base, "traqen-mobile-"));
  let browser, server, cdp;
  try {
    await bundle(output);
    server = http
      .createServer((req, res) => {
        const name = path.basename(new URL(req.url, "http://localhost").pathname);
        if (!name) {
          res.end(
            '<!doctype html><html><head><meta name="viewport" content="width=device-width, initial-scale=1"><link rel="stylesheet" href="/app.css"></head><body><div id="root"></div><script src="/app.js"></script></body></html>'
          );
          return;
        }
        if (
          !/^[\w.-]+\.(js|css)$/.test(name) ||
          !fs.existsSync(path.join(output, name))
        ) {
          res.writeHead(404).end();
          return;
        }
        res.setHeader(
          "Content-Type",
          name.endsWith("css") ? "text/css" : "text/javascript"
        );
        fs.createReadStream(path.join(output, name)).pipe(res);
      })
      .listen(0, "127.0.0.1");
    await once(server, "listening");
    const candidates = [
      process.env.CHROME_PATH,
      process.platform === "win32" &&
        path.join(
          process.env.PROGRAMFILES || "",
          "Google/Chrome/Application/chrome.exe"
        ),
      process.platform === "linux" && "/usr/bin/chromium",
      process.platform === "darwin" &&
        "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
    ].filter(Boolean);
    const executable = candidates.find((name) => fs.existsSync(name));
    assert.ok(executable, "Set CHROME_PATH to a local Chrome/Chromium executable");
    browser = spawn(
      executable,
      [
        "--headless=new",
        "--no-first-run",
        "--no-default-browser-check",
        "--remote-debugging-port=0",
        `--user-data-dir=${path.join(output, "profile")}`,
        "about:blank",
      ],
      { stdio: ["ignore", "ignore", "pipe"] }
    );
    const endpoint = await new Promise((resolve, reject) => {
      const timer = setTimeout(
        () => reject(new Error("Chromium startup timeout")),
        15000
      );
      browser.once("error", reject);
      browser.stderr.on("data", (chunk) => {
        const match = chunk.toString().match(/DevTools listening on (ws:\/\/\S+)/);
        if (match) {
          clearTimeout(timer);
          resolve(match[1]);
        }
      });
    });
    const targets = await (
      await fetch(`http://${new URL(endpoint).host}/json/list`)
    ).json();
    cdp = await connect(
      targets.find((target) => target.type === "page").webSocketDebuggerUrl
    );
    const origin = `http://127.0.0.1:${server.address().port}`;
    const failures = [];
    const rows = [];

    for (const vp of VIEWPORTS) {
      for (const section of SECTIONS) {
        await cdp.send("Emulation.setDeviceMetricsOverride", {
          width: vp.width,
          height: vp.height,
          deviceScaleFactor: vp.mobile ? 2 : 1,
          mobile: vp.mobile,
          screenWidth: vp.width,
          screenHeight: vp.height,
        });
        await cdp.send("Emulation.setTouchEmulationEnabled", {
          enabled: vp.mobile,
          ...(vp.mobile ? { maxTouchPoints: 5 } : {}),
        });
        await cdp.send("Page.navigate", { url: `${origin}/?section=${section}` });
        for (let i = 0; i < 150; i++) {
          if (await cdp.evaluate("!!window.fixtureReady")) break;
          await pause(50);
        }
        const ready = await cdp.evaluate("!!window.fixtureReady");
        if (!ready) {
          console.log("ERRORS", section, vp.name, cdp.errors);
        }
        assert.equal(ready, true, `Fixture ready: ${section} @ ${vp.name}`);
        await pause(400);

        const metrics = await cdp.evaluate(`(() => {
          const vw = window.innerWidth;
          const offenders = [];
          for (const el of document.querySelectorAll('*')) {
            const r = el.getBoundingClientRect();
            if (r.width > 0 && r.right > vw + 1.5) {
              const style = getComputedStyle(el);
              if (style.position === 'fixed') continue;
              const scroller = el.parentElement && el.parentElement.closest('.overflow-x-auto, .no-scrollbar, [class*="overflow-x-auto"]');
              if (scroller) continue;
              if (String(el.className).includes('shrink-0') && el.closest('[class*="overflow-x-auto"], .no-scrollbar')) continue;
              offenders.push({ tag: el.tagName.toLowerCase(), cls: String(el.className).slice(0, 80), right: Math.round(r.right) });
            }
          }
          const overflow = document.documentElement.scrollWidth > vw + 1;

          const inputFonts = [];
          if (vw < 768) {
            for (const el of document.querySelectorAll('input:not([type=hidden]):not([type=checkbox]):not([type=radio]), textarea, select, button[aria-haspopup=listbox]')) {
              const style = getComputedStyle(el);
              const r = el.getBoundingClientRect();
              if (style.display === 'none' || style.visibility === 'hidden' || r.width === 0) continue;
              const size = parseFloat(style.fontSize);
              if (size < 16) inputFonts.push({ tag: el.tagName.toLowerCase(), aria: el.getAttribute('aria-label') || el.placeholder || '', size });
            }
          }

          const smallTargets = [];
          if (vw < 1024) {
            const seen = new Set();
            for (const el of document.querySelectorAll('button, [role=button], [role=tab], [role=menuitem], nav a[href]')) {
              if (el.closest('[aria-hidden=true]') || el.hasAttribute('inert')) continue;
              if (el.hasAttribute('data-compact-hit')) continue;
              const style = getComputedStyle(el);
              const r = el.getBoundingClientRect();
              if (style.display === 'none' || style.visibility === 'hidden' || r.width === 0 || r.height === 0) continue;
              if (el.closest('.no-scrollbar, .overflow-x-auto') && r.width < 1) continue;
              // Inline text links and tabs inside horizontally scrolling segmented controls
              // are exempt only when they carry the segmented-tab class (CSS raises them).
              const key = el.getAttribute('aria-label') || el.textContent.trim().slice(0, 24) || el.tagName;
              if (seen.has(key)) continue;
              const w = r.width, h = r.height;
              if ((w < 43.5 || h < 43.5)) {
                // Ignore elements clipped outside viewport by scroll containers' own scroll.
                seen.add(key);
                smallTargets.push({ tag: el.tagName.toLowerCase(), key, w: Math.round(w), h: Math.round(h), cls: String(el.className).slice(0, 60) });
              }
            }
          }

          const aside = document.querySelector('aside');
          const tabBar = document.querySelector('.mobile-tab-bar-shell');
          const asideVisible = aside ? getComputedStyle(aside).display !== 'none' : false;
          const tabBarVisible = tabBar ? getComputedStyle(tabBar).display !== 'none' : false;

          return { overflow, offenders: offenders.slice(0, 6), inputFonts: inputFonts.slice(0, 6), smallTargets: smallTargets.slice(0, 12), asideVisible, tabBarVisible };
        })()`);

        const problems = [];
        if (metrics.overflow || metrics.offenders.length) {
          problems.push(
            `overflow: ${JSON.stringify(metrics.offenders)}`
          );
        }
        if (metrics.inputFonts.length) {
          problems.push(`input font <16px: ${JSON.stringify(metrics.inputFonts)}`);
        }
        if (metrics.smallTargets.length) {
          problems.push(`small targets: ${JSON.stringify(metrics.smallTargets)}`);
        }
        if (section === "shell-full") {
          const wantAside = vp.width >= 768;
          if (metrics.asideVisible !== wantAside) {
            problems.push(`aside visible=${metrics.asideVisible}, want ${wantAside}`);
          }
          if (metrics.tabBarVisible !== !wantAside) {
            problems.push(`tabBar visible=${metrics.tabBarVisible}, want ${!wantAside}`);
          }
        }
        rows.push({ vp: vp.name, section, ok: problems.length === 0 });
        if (problems.length) {
          failures.push(`${vp.name} ${section}: ${problems.join(" | ")}`);
        }
      }
    }

    const okCount = rows.filter((r) => r.ok).length;
    console.log(`Mobile viewport checks: ${okCount}/${rows.length} passed`);
    for (const f of failures) console.log("FAIL " + f);
    if (failures.length) {
      process.exitCode = 1;
    }
  } finally {
    try {
      cdp?.close();
    } catch {}
    try {
      browser?.kill();
    } catch {}
    try {
      server?.close();
    } catch {}
    try {
      fs.rmSync(output, { recursive: true, force: true });
    } catch {}
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
