const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { test } = require("node:test");
const root = path.resolve(__dirname, "..");
const read = (rel) => fs.readFileSync(path.join(root, rel), "utf8");

test("coarse pointers raise inline pills and nav rows to 44px", () => {
  const css = read("app/globals.css");
  assert.match(css, /@media \(pointer: coarse\)/);
  assert.match(css, /\.pill-btn,[\s\S]*?\.nav-item\s*\{[\s\S]*?min-height: 44px/);
});

test("route view transitions keep the route-in animation", () => {
  const css = read("app/globals.css");
  assert.match(css, /::view-transition-new\(\.route-in\)/);
  assert.match(css, /@keyframes route-in/);
});

test("route view transitions keep the live shell instead of a frozen root snapshot", () => {
  const css = read("app/globals.css");
  assert.match(
    css,
    /::view-transition-old\(root\),\s*::view-transition-new\(root\)\s*\{\s*display:\s*none;/
  );
});

test("no route loading fallbacks replace the page tree", () => {
  const appDir = path.join(root, "app");
  const found = [];
  const walk = (dir) => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) walk(full);
      else if (entry.name === "loading.tsx") found.push(full);
    }
  };
  walk(appDir);
  assert.deepEqual(found, []);
});

test("mobile tab bar keeps labels visible, animates the active pill and fades below md", () => {
  const src = read("components/shell/mobile-tab-bar.tsx");
  assert.match(src, /md:hidden/);
  assert.match(src, /layoutId="mobile-tab-active"/);
  assert.doesNotMatch(src, /max-\[360px\]:hidden/);
});

test("sidebar is a compact rail at md and labelled at lg", () => {
  const src = read("components/shell/app-sidebar.tsx");
  assert.match(src, /md:w-16/);
  assert.match(src, /lg:w-64/);
  assert.match(src, /hidden truncate lg:inline/);
});

test("form primitives use 16px text on phones to stop iOS zoom", () => {
  assert.match(read("components/ui/input.tsx"), /text-base[^"]*lg:text-sm/);
  assert.match(read("components/ui/textarea.tsx"), /text-base[^"]*lg:text-sm/);
  assert.match(read("components/ui/select.tsx"), /text-base[^"]*lg:text-sm/);
});

test("bottom sheets carry a drag handle", () => {
  assert.match(read("components/shared/modal-shell.tsx"), /rounded-full bg-white\/20/);
});

test("floating add button clears the mobile tab bar", () => {
  const src = read("components/shared/fab-plus.tsx");
  assert.match(src, /safe-area-inset-bottom/);
  assert.match(src, /md:bottom-6/);
});
