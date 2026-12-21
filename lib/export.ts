/** Pure helpers for the data export.
 *  No I/O, no framework imports — testable with the node test runner. */

const IDENTIFIER_KEYS = new Set(["id", "calendar_token", "email_internal"]);

/** True when an object key is an internal identifier that must never leave
 *  the app: `id`, any `*_id` relation (e.g. `user_id`, `track_id`, `phase_id`),
 *  or a token/secret column. */
function isIdentifierKey(key: string): boolean {
  return IDENTIFIER_KEYS.has(key) || key.endsWith("_id");
}

/** Recursively strip internal identifier keys from objects at every depth.
 *  Arrays are mapped element-wise, primitives pass through untouched. */
export function stripIdentifiers<T>(value: T): T {
  if (Array.isArray(value)) {
    return value.map((item) => stripIdentifiers(item)) as unknown as T;
  }
  if (value !== null && typeof value === "object") {
    const out: Record<string, unknown> = {};
    for (const [key, entry] of Object.entries(value as Record<string, unknown>)) {
      if (isIdentifierKey(key)) continue;
      out[key] = stripIdentifiers(entry);
    }
    return out as T;
  }
  return value;
}
