const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { test } = require("node:test");
const { createLoader } = require("./helpers/load-ts.cjs");

const root = path.resolve(__dirname, "..");
const loadTs = createLoader();
const { googleAvatarUrl } = loadTs("lib/profile-avatar.ts");

test("googleAvatarUrl reads picture from Google metadata", () => {
  assert.equal(
    googleAvatarUrl({ picture: "https://lh3.googleusercontent.com/a/abc=s96-c" }),
    "https://lh3.googleusercontent.com/a/abc=s96-c"
  );
});

test("googleAvatarUrl falls back to avatar_url", () => {
  assert.equal(
    googleAvatarUrl({ avatar_url: "https://lh3.googleusercontent.com/a/xyz" }),
    "https://lh3.googleusercontent.com/a/xyz"
  );
});

test("googleAvatarUrl rejects non-googleusercontent hosts", () => {
  assert.equal(googleAvatarUrl({ picture: "https://evil.example/a.png" }), null);
  assert.equal(
    googleAvatarUrl({ picture: "https://googleusercontent.com.evil.example/a.png" }),
    null
  );
});

test("googleAvatarUrl rejects http and missing metadata", () => {
  assert.equal(
    googleAvatarUrl({ picture: "http://lh3.googleusercontent.com/a/abc" }),
    null
  );
  assert.equal(googleAvatarUrl({}), null);
  assert.equal(googleAvatarUrl(null), null);
});

test("avatar route requires auth and proxies only allowlisted hosts", () => {
  const source = fs.readFileSync(
    path.join(root, "app/api/profile/avatar/route.ts"),
    "utf8"
  );
  assert.match(source, /getVerifiedUser\(supabase\)/);
  assert.match(source, /googleAvatarUrl/);
  assert.match(source, /status:\s*401/);
  assert.match(source, /content-type/i);
  assert.match(source, /private, max-age=/);
  assert.doesNotMatch(source, /console\.(log|error|warn)\([^)]*picture/);
});

test("profile API returns avatar availability, not the raw Google URL", () => {
  const source = fs.readFileSync(path.join(root, "app/api/profile/route.ts"), "utf8");
  assert.match(source, /avatar:/);
  assert.match(source, /\/api\/profile\/avatar/);
  assert.doesNotMatch(source, /googleusercontent/);
});
