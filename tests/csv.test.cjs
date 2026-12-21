const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { test } = require("node:test");
const { createLoader, root } = require("./helpers/load-ts.cjs");

const loadTs = createLoader();
const { parseCsv, serializeCsv, csvToObjects } = loadTs("lib/csv.ts");
const { stripIdentifiers } = loadTs("lib/export.ts");

test("parseCsv handles plain rows, CRLF and LF", () => {
  assert.deepEqual(parseCsv("a,b\r\n1,2\r\n"), [
    ["a", "b"],
    ["1", "2"],
  ]);
  assert.deepEqual(parseCsv("a,b\n1,2"), [
    ["a", "b"],
    ["1", "2"],
  ]);
});

test("parseCsv handles quoted fields, escaped quotes and embedded newlines", () => {
  const text = 'name,notes\r\n"Acme, Inc.","He said ""hi""\r\nthen left"\r\n';
  assert.deepEqual(parseCsv(text), [
    ["name", "notes"],
    ["Acme, Inc.", 'He said "hi"\r\nthen left'],
  ]);
});

test("parseCsv strips a UTF-8 BOM and drops blank trailing lines", () => {
  assert.deepEqual(parseCsv("\ufeffa,b\r\n1,2\r\n\r\n"), [
    ["a", "b"],
    ["1", "2"],
  ]);
});

test("serializeCsv quotes only when needed and uses CRLF", () => {
  const csv = serializeCsv(["a", "b"], [{ a: "plain", b: "x,y" }]);
  assert.equal(csv, 'a,b\r\nplain,"x,y"\r\n');
});

test("serializeCsv escapes quotes and guards formula injection", () => {
  const csv = serializeCsv(
    ["name", "note"],
    [
      { name: '=HYPERLINK("http://evil")', note: "+1" },
      { name: "-2", note: "@cmd" },
    ]
  );
  const rows = parseCsv(csv);
  assert.equal(rows[1][0].startsWith("'="), true);
  assert.equal(rows[1][1], "'+1");
  assert.equal(rows[2][0], "'-2");
  assert.equal(rows[2][1], "'@cmd");
});

test("serializeCsv accepts positional rows and keeps nulls empty", () => {
  assert.equal(serializeCsv(["a", "b"], [["x", null]]), "a,b\r\nx,\r\n");
});

test("csvToObjects maps rows by headers with empty defaults", () => {
  const rows = parseCsv("company,status\r\nAcme,Applied\r\nBeta\r\n");
  const records = csvToObjects(["company", "status"])(rows.slice(1));
  assert.deepEqual(records, [
    { company: "Acme", status: "Applied" },
    { company: "Beta", status: "" },
  ]);
});

test("stripIdentifiers removes internal ids at every depth and keeps data", () => {
  const job = {
    id: "job-1",
    user_id: "user-1",
    company: "Acme",
    status: "Applied",
    calendar_token: "tok",
    email_internal: "me@example.com",
    interviews: [
      { id: "round-1", date: "2026-11-10", round: "Screen", outcome: "Passed" },
      { id: "round-2", date: "2026-12-01", round: "Technical", outcome: "Pending" },
    ],
  };
  const stripped = stripIdentifiers(job);
  assert.deepEqual(stripped, {
    company: "Acme",
    status: "Applied",
    interviews: [
      { date: "2026-11-10", round: "Screen", outcome: "Passed" },
      { date: "2026-12-01", round: "Technical", outcome: "Pending" },
    ],
  });

  const bundle = {
    track_phases: [{ id: "p1", track_id: "t1", title: "Phase 1", phase_id: "p1" }],
    track_items: [{ id: "i1", track_id: "t1", phase_id: "p1", title: "Step 1", done: true }],
    learning_tracks: [{ id: "t1", title: "Learn Rust", end_date: "2027-01-01" }],
  };
  assert.deepEqual(stripIdentifiers(bundle), {
    track_phases: [{ title: "Phase 1" }],
    track_items: [{ title: "Step 1", done: true }],
    learning_tracks: [{ title: "Learn Rust", end_date: "2027-01-01" }],
  });

  // Arrays of primitives, nulls and primitives pass through untouched.
  assert.deepEqual(stripIdentifiers([1, null, "x"]), [1, null, "x"]);
  assert.equal(stripIdentifiers(null), null);
  assert.equal(stripIdentifiers("plain"), "plain");
  // Non-id keys that merely contain "id" are kept.
  assert.deepEqual(stripIdentifiers({ identity: "a", grid: 2, id: "x" }), {
    identity: "a",
    grid: 2,
  });
});

test("export CSV column arrays contain no id columns", () => {
  const source = fs.readFileSync(path.join(root, "app/api/export/route.ts"), "utf8");
  const arrays = ["JOB_COLUMNS", "HACKATHON_COLUMNS", "TASK_COLUMNS", "NOTE_COLUMNS", "TRACK_COLUMNS"];
  for (const name of arrays) {
    const match = source.match(new RegExp(`const ${name} = \\[([\\s\\S]*?)\\] as const;`));
    assert.ok(match, `${name} not found`);
    const entries = [...match[1].matchAll(/"([^"]+)"/g)].map((m) => m[1]);
    assert.ok(entries.length > 0, `${name} is empty`);
    for (const entry of entries) {
      assert.equal(entry === "id" || entry.endsWith("_id"), false, `${name} has ${entry}`);
    }
  }
  // JSON bundle and CSV flattening both sanitize.
  assert.match(source, /stripIdentifiers\(/);
});

test("export route is auth-scoped and supports CSV and JSON bundle", () => {
  const source = fs.readFileSync(path.join(root, "app/api/export/route.ts"), "utf8");
  assert.match(source, /getVerifiedUser\(supabase\)/);
  assert.match(source, /status: 401/);
  assert.match(source, /text\/csv; charset=utf-8/);
  assert.match(source, /traqen-export\.json/);
  assert.match(source, /serializeCsv/);
  assert.match(source, /attachment; filename=/);
});

test("import action validates section, caps rows and scopes inserts to user", () => {
  const source = fs.readFileSync(path.join(root, "lib/actions/import.ts"), "utf8");
  assert.match(source, /"use server"/);
  assert.match(source, /getVerifiedUser\(supabase\)/);
  assert.match(source, /MAX_ROWS = 1000/);
  assert.match(source, /user_id: user\.id/);
  assert.match(source, /revalidatePath\("\/"\)/);
  assert.match(source, /parseCsv\(csvText\)/);
  // Column names are never interpolated into queries.
  assert.doesNotMatch(source, /\.rpc\(/);
});
