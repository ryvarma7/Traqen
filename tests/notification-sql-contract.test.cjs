const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { test } = require("node:test");

const root = path.resolve(__dirname, "..");
const files = {
  schema: fs.readFileSync(path.join(root, "supabase/schema.sql"), "utf8"),
  migrations: fs.readFileSync(path.join(root, "supabase/schema-migrations.sql"), "utf8"),
};

for (const [name, sql] of Object.entries(files)) {
  test(`notification tables exist in ${name}`, () => {
    for (const table of [
      "push_subscriptions",
      "notification_preferences",
      "notification_deliveries",
    ]) {
      assert.match(sql, new RegExp(`create table if not exists public\\.${table}\\b`));
    }
  });

  test(`RLS is enabled on every notification table in ${name}`, () => {
    for (const table of [
      "push_subscriptions",
      "notification_preferences",
      "notification_deliveries",
    ]) {
      assert.match(
        sql,
        new RegExp(`alter table public\\.${table} enable row level security;`)
      );
    }
  });

  test(`register_push_subscription function is defined and locked down in ${name}`, () => {
    assert.match(sql, /create or replace function public\.register_push_subscription\s*\(/);
    assert.match(
      sql,
      /revoke all on function public\.register_push_subscription\(text, text, text, text, text\) from public, anon;/
    );
  });

  test(`notification_deliveries is select-only for authenticated in ${name}`, () => {
    assert.match(sql, /grant select on public\.notification_deliveries to authenticated;/);
    assert.doesNotMatch(sql, /(insert|update|delete)[^;]*on public\.notification_deliveries to authenticated/i);
  });
}

for (const [name, sql] of Object.entries(files)) {
  test(`notification_snoozes exists with RLS and grants in ${name}`, () => {
    assert.match(sql, /create table if not exists public\.notification_snoozes\b/);
    assert.match(sql, /alter table public\.notification_snoozes enable row level security;/);
    assert.match(sql, /grant select, insert, update, delete on public\.notification_snoozes to authenticated;/);
    assert.match(sql, /grant select, insert, update, delete on public\.notification_snoozes to service_role;/);
  });
}
