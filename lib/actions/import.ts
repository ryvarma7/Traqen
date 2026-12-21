"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { getVerifiedUser } from "@/lib/supabase/auth";
import { parseCsv, csvToObjects } from "@/lib/csv";
import { isValidDateOnly } from "@/lib/dates";
import { HACKATHON_STATUSES, JOB_STATUSES, PRIORITIES, TASK_STATUSES } from "@/lib/types";

type ImportSection = "jobs" | "hackathons" | "tasks";
type ImportResult = { imported?: number; error?: string };

const MAX_ROWS = 1000;
const BATCH_SIZE = 500;

/** Normalize a header cell so "Follow Up Date", "follow_up_date" and
 *  "followup-date" all resolve to the same key. */
function normalizeHeader(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9]/g, "");
}

function pick(record: Record<string, string>, keys: string[]): string {
  for (const key of keys) {
    const value = record[normalizeHeader(key)];
    if (typeof value === "string" && value.trim() !== "") return value.trim();
  }
  return "";
}

function textOrNull(value: string, max: number): string | null {
  if (!value) return null;
  return value.slice(0, max);
}

function dateOrNull(value: string): string | null {
  if (!value) return null;
  return /^\d{4}-\d{2}-\d{2}$/.test(value) && isValidDateOnly(value) ? value : null;
}

function urlOrNull(value: string): string | null {
  if (!value) return null;
  try {
    const url = new URL(value);
    if ((url.protocol === "https:" || url.protocol === "http:") && /^https?:\/\/[^\s]+$/i.test(value)) {
      return value;
    }
  } catch {
    // Invalid URL — drop it rather than failing the whole import.
  }
  return null;
}

function statusOr<T extends string>(value: string, allowed: readonly T[], fallback: T): T {
  const match = allowed.find((s) => s.toLowerCase() === value.toLowerCase());
  return match ?? fallback;
}

function buildRows(section: ImportSection, records: Record<string, string>[]) {
  const has = (aliases: string[]) =>
    records.length > 0 && aliases.some((a) => normalizeHeader(a) in records[0]);
  const get = (record: Record<string, string>, aliases: string[]) =>
    pick(record, aliases);

  if (section === "jobs") {
    if (!has(["company"])) return { error: "CSV is missing a company column." as const };
    const rows = records.flatMap((record) => {
      const company = get(record, ["company"]).slice(0, 500);
      if (!company) return [];
      return [
        {
          company,
          role_type: textOrNull(get(record, ["role_type", "role"]), 500),
          status: statusOr(get(record, ["status"]), JOB_STATUSES, "Saved" as const),
          stage_detail: textOrNull(get(record, ["stage_detail", "stage"]), 5000),
          priority: statusOr(get(record, ["priority"]), PRIORITIES, "Medium" as const),
          location_mode: textOrNull(get(record, ["location_mode", "location"]), 500),
          start_date: dateOrNull(get(record, ["start_date"])),
          end_date: dateOrNull(get(record, ["end_date"])),
          deadline: dateOrNull(get(record, ["deadline"])),
          applied_date: dateOrNull(get(record, ["applied_date"])),
          follow_up_date: dateOrNull(get(record, ["follow_up_date", "followup_date"])),
          application_link: urlOrNull(get(record, ["application_link", "link", "url"])),
          source: textOrNull(get(record, ["source"]), 500),
          contact_person: textOrNull(get(record, ["contact_person", "contact"]), 500),
          salary_range: textOrNull(get(record, ["salary_range", "salary"]), 500),
          next_action: textOrNull(get(record, ["next_action"]), 5000),
          resume_version: textOrNull(get(record, ["resume_version", "resume"]), 500),
          job_description: textOrNull(get(record, ["job_description", "description"]), 5000),
          notes: textOrNull(get(record, ["notes"]), 5000),
          updated_at: new Date().toISOString(),
        },
      ];
    });
    return { rows };
  }

  if (section === "hackathons") {
    if (!has(["hackathon_name", "name"])) {
      return { error: "CSV is missing a hackathon_name column." as const };
    }
    const rows = records.flatMap((record) => {
      const name = get(record, ["hackathon_name", "name"]).slice(0, 500);
      if (!name) return [];
      const teamSizeRaw = get(record, ["team_size"]);
      const teamSize = /^\d+$/.test(teamSizeRaw) ? Number(teamSizeRaw) : null;
      return [
        {
          hackathon_name: name,
          organizing_company: textOrNull(get(record, ["organizing_company", "organizer", "company"]), 500),
          type: textOrNull(get(record, ["type"]), 200),
          purpose: textOrNull(get(record, ["purpose"]), 2000),
          theme_track: textOrNull(get(record, ["theme_track", "theme"]), 500),
          track_details: textOrNull(get(record, ["track_details"]), 5000),
          mode: textOrNull(get(record, ["mode"]), 200),
          team_size: teamSize !== null && teamSize >= 1 && teamSize <= 50 ? teamSize : null,
          team_members: textOrNull(get(record, ["team_members"]), 2000),
          status: statusOr(get(record, ["status"]), HACKATHON_STATUSES, "Saved" as const),
          round_detail: textOrNull(get(record, ["round_detail", "round"]), 500),
          priority: statusOr(get(record, ["priority"]), PRIORITIES, "Medium" as const),
          start_date: dateOrNull(get(record, ["start_date"])),
          end_date: dateOrNull(get(record, ["end_date"])),
          deadline: dateOrNull(get(record, ["deadline"])),
          applied_date: dateOrNull(get(record, ["applied_date"])),
          follow_up_date: dateOrNull(get(record, ["follow_up_date", "followup_date"])),
          application_link: urlOrNull(get(record, ["application_link", "link", "url"])),
          source: textOrNull(get(record, ["source"]), 500),
          result_rank: textOrNull(get(record, ["result_rank", "rank"]), 500),
          project_link: urlOrNull(get(record, ["project_link"])),
          notes: textOrNull(get(record, ["notes"]), 5000),
          updated_at: new Date().toISOString(),
        },
      ];
    });
    return { rows };
  }

  if (!has(["title", "task", "task_title"])) {
    return { error: "CSV is missing a title column." as const };
  }
  const rows = records.flatMap((record) => {
    const title = get(record, ["title", "task", "task_title"]).slice(0, 500);
    if (!title) return [];
    const relatedTypeRaw = get(record, ["related_type"]).toLowerCase();
    const relatedType =
      relatedTypeRaw === "job" || relatedTypeRaw === "hackathon" ? relatedTypeRaw : null;
    const relatedName = textOrNull(get(record, ["related_name", "related"]), 200);
    return [
      {
        title,
        description: textOrNull(get(record, ["description"]), 5000),
        notes: textOrNull(get(record, ["notes"]), 5000),
        status: statusOr(get(record, ["status"]), TASK_STATUSES, "To do" as const),
        priority: statusOr(get(record, ["priority"]), PRIORITIES, "Medium" as const),
        due_date: dateOrNull(get(record, ["due_date", "due"])),
        category: textOrNull(get(record, ["category"]), 200),
        // Keep the pair consistent: both set or neither.
        related_type: relatedType && relatedName ? relatedType : null,
        related_name: relatedType && relatedName ? relatedName : null,
        updated_at: new Date().toISOString(),
      },
    ];
  });
  return { rows };
}

/** Import jobs, hackathons or tasks from CSV text for the signed-in user.
 *  Column names are mapped through a fixed whitelist (never used as SQL);
 *  unknown columns are ignored, invalid rows are skipped. */
export async function importCsv(
  section: ImportSection,
  csvText: string
): Promise<ImportResult> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await getVerifiedUser(supabase);
  if (!user) return { error: "Your session has expired. Please sign in again." };

  if (section !== "jobs" && section !== "hackathons" && section !== "tasks") {
    return { error: "Unknown import section." };
  }
  if (typeof csvText !== "string" || csvText.trim() === "") {
    return { error: "The CSV file is empty." };
  }
  if (csvText.length > 2_000_000) {
    return { error: "That CSV file is too large. Keep it under 2 MB." };
  }

  const parsed = parseCsv(csvText);
  if (parsed.length < 2) {
    return { error: "The CSV needs a header row and at least one data row." };
  }

  const headers = parsed[0].map((h) => h.trim());
  const normalizedHeaders = headers.map(normalizeHeader);
  const records = csvToObjects(normalizedHeaders)(parsed.slice(1));
  if (records.length > MAX_ROWS) {
    return { error: `Import is limited to ${MAX_ROWS} rows at a time.` };
  }

  const built = buildRows(section, records);
  if ("error" in built && built.error) return { error: built.error };
  const rows = built.rows ?? [];
  if (rows.length === 0) {
    return { error: "No valid rows found. Check that the name or title column is filled in." };
  }

  const table =
    section === "jobs" ? "job_applications" : section === "hackathons" ? "hackathons" : "tasks";

  let imported = 0;
  for (let i = 0; i < rows.length; i += BATCH_SIZE) {
    const chunk = rows.slice(i, i + BATCH_SIZE).map((row) => ({
      ...row,
      user_id: user.id,
    }));
    const { error } = await supabase.from(table).insert(chunk);
    if (error) {
      if (imported === 0) {
        return { error: "Unable to import the CSV. Check the file and try again." };
      }
      break;
    }
    imported += chunk.length;
  }

  revalidatePath("/");
  if (section === "jobs" || section === "hackathons") revalidatePath("/applications");
  if (section === "tasks") revalidatePath("/tasks");

  return { imported };
}
