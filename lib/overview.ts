/**
 * Pure derivations for the hub's section customization. No framework imports,
 * so it can be shared by the page, the client modal and the node test runner.
 */

export const OVERVIEW_SECTION_KEYS = [
  "attention",
  "tracks_hero",
  "tasks",
  "applications",
  "tracks",
  "momentum",
  "calendar",
  "notes",
] as const;

export type OverviewSectionKey = (typeof OVERVIEW_SECTION_KEYS)[number];

export const DEFAULT_OVERVIEW_ORDER: readonly OverviewSectionKey[] = OVERVIEW_SECTION_KEYS;

export const OVERVIEW_SECTION_LABELS: Record<OverviewSectionKey, string> = {
  attention: "Needs attention",
  tracks_hero: "Focus step",
  tasks: "Tasks",
  applications: "Applications",
  tracks: "Learning tracks",
  momentum: "Momentum",
  calendar: "Calendar",
  notes: "Notes",
};

const VALID_KEYS = new Set<string>(OVERVIEW_SECTION_KEYS);

function isValidKey(value: unknown): value is OverviewSectionKey {
  return typeof value === "string" && VALID_KEYS.has(value);
}

/**
 * Normalize a saved section order: keep valid known keys in the given order,
 * drop duplicates and unknown entries, then append any missing sections in the
 * default order so older saved lists recover when new sections ship.
 */
export function sanitizeOverviewOrder(value: unknown): string[] {
  const result: string[] = [];
  const seen = new Set<string>();

  if (Array.isArray(value)) {
    for (const item of value) {
      if (!isValidKey(item) || seen.has(item)) continue;
      seen.add(item);
      result.push(item);
    }
  }

  for (const key of DEFAULT_OVERVIEW_ORDER) {
    if (seen.has(key)) continue;
    seen.add(key);
    result.push(key);
  }

  return result;
}

/**
 * Read `overview_hidden` / `overview_order` out of `profiles.preferences`.
 * Forgiving: non-object or corrupted preferences fall back to defaults.
 */
export function parseOverviewPreferences(preferences: unknown): {
  hidden: string[];
  order: string[];
} {
  const prefs =
    preferences && typeof preferences === "object" && !Array.isArray(preferences)
      ? (preferences as Record<string, unknown>)
      : {};

  const hiddenRaw = prefs.overview_hidden;
  const hidden: string[] = [];
  const seenHidden = new Set<string>();
  if (Array.isArray(hiddenRaw)) {
    for (const item of hiddenRaw) {
      if (!isValidKey(item) || seenHidden.has(item)) continue;
      seenHidden.add(item);
      hidden.push(item);
    }
  }

  return {
    hidden,
    order: sanitizeOverviewOrder(prefs.overview_order),
  };
}
