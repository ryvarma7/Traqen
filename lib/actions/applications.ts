"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { getVerifiedUser } from "@/lib/supabase/auth";
import { safeActionError } from "@/lib/action-errors";
import { isValidDateOnly } from "@/lib/dates";
import { HACKATHON_STATUSES, JOB_STATUSES, PRIORITIES } from "@/lib/types";
import { sanitizeChecklist, type SubmissionChecklist } from "@/lib/submission-checklist";

type ActionResult = { error?: string };

const DATE_FIELDS = [
  "start_date",
  "end_date",
  "deadline",
  "applied_date",
  "follow_up_date",
] as const;
const idSchema = z.string().uuid();

const optionalText = (max = 5000) =>
  z.preprocess(
    (value) => (typeof value === "string" && value.trim() === "" ? undefined : value),
    z.string().max(max).optional()
  );
const optionalDate = () =>
  z.preprocess(
    (value) => (value === "" ? undefined : value),
    z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/)
      .refine(isValidDateOnly, "Expected a real calendar date")
      .optional()
  );
const optionalUrl = () =>
  z.preprocess(
    (value) => (value === "" ? undefined : value),
    z
      .string()
      .url()
      .refine((value) => {
        try {
          const url = new URL(value.trim());
          return (
            (url.protocol === "https:" || url.protocol === "http:") &&
            /^https?:\/\/[^\s]+$/i.test(value.trim())
          );
        } catch {
          return false;
        }
      }, "Enter an http(s) URL")
      .transform((value) => value.trim())
      .optional()
  );

const interviewRoundSchema = z
  .object({
    id: z.string().trim().min(1).max(64),
    date: z.preprocess(
      (value) => (value === "" || value == null ? undefined : value),
      z
        .string()
        .regex(/^\d{4}-\d{2}-\d{2}$/)
        .refine(isValidDateOnly, "Expected a real calendar date")
        .optional()
    ),
    round: z.string().max(200).optional(),
    outcome: z.string().max(50).optional(),
    questions: z.string().max(5000).optional(),
    notes: z.string().max(5000).optional(),
  })
  .transform((round) => ({
    id: round.id,
    date: round.date ?? "",
    round: round.round?.trim() ?? "",
    outcome: round.outcome?.trim() ?? "",
    questions: round.questions ?? "",
    notes: round.notes ?? "",
  }));

const interviewsSchema = z.preprocess(
  (value) => (value == null || value === "" ? [] : value),
  z.array(interviewRoundSchema).max(50)
);

const checklistSchema = z.preprocess(
  (value) => sanitizeChecklist(value),
  z.record(z.string(), z.boolean())
);

const jobSchema = z.object({
  company: z.string().trim().min(1).max(500),
  role_type: optionalText(), stage_detail: optionalText(), location_mode: optionalText(),
  source: optionalText(), contact_person: optionalText(), notes: optionalText(),
  resume_version: optionalText(200),
  job_description: optionalText(20000),
  interviews: interviewsSchema,
  status: z.enum(JOB_STATUSES), priority: z.enum(PRIORITIES),
  start_date: optionalDate(), end_date: optionalDate(), deadline: optionalDate(),
  applied_date: optionalDate(), follow_up_date: optionalDate(),
  application_link: optionalUrl(),
});

const hackathonSchema = z.object({
  hackathon_name: z.string().trim().min(1).max(500), organizing_company: optionalText(),
  type: optionalText(), purpose: optionalText(), theme_track: optionalText(),
  track_details: optionalText(), mode: optionalText(), team_members: optionalText(),
  round_detail: optionalText(), result_rank: optionalText(), notes: optionalText(),
  status: z.enum(HACKATHON_STATUSES), priority: z.enum(PRIORITIES),
  team_size: z.preprocess((value) => value === "" ? undefined : value,
    z.coerce.number().int().min(1).max(50).optional()),
  start_date: optionalDate(), end_date: optionalDate(), deadline: optionalDate(),
  applied_date: optionalDate(), follow_up_date: optionalDate(),
  application_link: optionalUrl(), project_link: optionalUrl(),
  submission_checklist: checklistSchema,
});

/** Empty strings/undefined from the form become nulls for Postgres.
 *  Undefined keys are kept as explicit `null`, because supabase-js drops
 *  `undefined` from the JSON body — which would silently skip clearing a
 *  column the user emptied. */
function normalize(values: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(values)) {
    if (key === "team_size") {
      out[key] = value === "" || value == null ? null : Number(value);
    } else if (key === "interviews") {
      out[key] = Array.isArray(value) ? value : [];
    } else if (key === "submission_checklist") {
      out[key] =
        value && typeof value === "object" && !Array.isArray(value)
          ? value
          : {};
    } else if ((DATE_FIELDS as readonly string[]).includes(key)) {
      out[key] = value || null;
    } else if (typeof value === "string" && value.trim() === "") {
      out[key] = null;
    } else {
      out[key] = value === undefined ? null : value;
    }
  }
  return out;
}

export async function saveJobApplication(
  values: Record<string, unknown>,
  id?: string
): Promise<ActionResult> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await getVerifiedUser(supabase);
  if (!user) return { error: "Your session has expired. Please sign in again." };
  if (id !== undefined && !idSchema.safeParse(id).success) {
    return { error: "Unable to save this application." };
  }

  const parsed = jobSchema.safeParse(values);
  if (!parsed.success) return { error: "Please check the application fields." };

  const payload = { ...normalize(parsed.data), updated_at: new Date().toISOString() };

  const result = id
    ? await supabase
        .from("job_applications")
        .update(payload)
        .eq("id", id)
        .eq("user_id", user.id)
        .select("id")
        .maybeSingle()
    : await supabase
        .from("job_applications")
        .insert({ ...payload, user_id: user.id })
        .select("id")
        .single();

  if (result.error) return { error: safeActionError(result.error, "Unable to save this application.") };
  if (id && !result.data) return { error: "That application no longer exists." };
  revalidatePath("/");
  revalidatePath("/applications");
  return {};
}

export async function deleteJobApplication(id: string): Promise<ActionResult> {
  const supabase = await createClient();
  const { data: { user } } = await getVerifiedUser(supabase);
  if (!user) return { error: "Your session has expired. Please sign in again." };
  if (!idSchema.safeParse(id).success) return { error: "Unable to delete this application." };
  const { data, error } = await supabase.from("job_applications").delete()
    .eq("id", id).eq("user_id", user.id).select("id").maybeSingle();
  if (error) return { error: safeActionError(error, "Unable to delete this application.") };
  if (!data) return { error: "That application no longer exists." };
  revalidatePath("/");
  revalidatePath("/applications");
  return {};
}

export async function saveHackathon(
  values: Record<string, unknown>,
  id?: string
): Promise<ActionResult> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await getVerifiedUser(supabase);
  if (!user) return { error: "Your session has expired. Please sign in again." };
  if (id !== undefined && !idSchema.safeParse(id).success) {
    return { error: "Unable to save this hackathon." };
  }

  const parsed = hackathonSchema.safeParse(values);
  if (!parsed.success) return { error: "Please check the hackathon fields." };

  const payload = { ...normalize(parsed.data), updated_at: new Date().toISOString() };

  const result = id
    ? await supabase
        .from("hackathons")
        .update(payload)
        .eq("id", id)
        .eq("user_id", user.id)
        .select("id")
        .maybeSingle()
    : await supabase
        .from("hackathons")
        .insert({ ...payload, user_id: user.id })
        .select("id")
        .single();

  if (result.error) return { error: safeActionError(result.error, "Unable to save this hackathon.") };
  if (id && !result.data) return { error: "That hackathon no longer exists." };
  revalidatePath("/");
  revalidatePath("/applications");
  return {};
}

/** Quick-save for the submission checklist checkboxes. Only canonical keys are
 *  kept; unknown keys are ignored so stale client state cannot write junk. */
export async function saveHackathonChecklist(
  id: string,
  checklist: Record<string, boolean>
): Promise<ActionResult> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await getVerifiedUser(supabase);
  if (!user) return { error: "Your session has expired. Please sign in again." };
  if (!idSchema.safeParse(id).success) {
    return { error: "Unable to save this checklist." };
  }

  const parsed = checklistSchema.safeParse(checklist);
  if (!parsed.success) return { error: "Unable to save this checklist." };

  const { data, error } = await supabase
    .from("hackathons")
    .update({
      submission_checklist: parsed.data as SubmissionChecklist,
      updated_at: new Date().toISOString(),
    })
    .eq("id", id)
    .eq("user_id", user.id)
    .select("id")
    .maybeSingle();
  if (error) return { error: safeActionError(error, "Unable to save this checklist.") };
  if (!data) return { error: "That hackathon no longer exists." };
  revalidatePath("/");
  revalidatePath("/applications");
  return {};
}

export async function deleteHackathon(id: string): Promise<ActionResult> {
  const supabase = await createClient();
  const { data: { user } } = await getVerifiedUser(supabase);
  if (!user) return { error: "Your session has expired. Please sign in again." };
  if (!idSchema.safeParse(id).success) return { error: "Unable to delete this hackathon." };
  const { data, error } = await supabase.from("hackathons").delete()
    .eq("id", id).eq("user_id", user.id).select("id").maybeSingle();
  if (error) return { error: safeActionError(error, "Unable to delete this hackathon.") };
  if (!data) return { error: "That hackathon no longer exists." };
  revalidatePath("/");
  revalidatePath("/applications");
  return {};
}

/** Notes-only saves — the full schemas require company/hackathon_name, so a
 *  quick-edit from the expanded row needs its own lightweight action. */
export async function saveJobApplicationNotes(
  id: string,
  notes: string
): Promise<ActionResult> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await getVerifiedUser(supabase);
  if (!user) return { error: "Your session has expired. Please sign in again." };
  if (!idSchema.safeParse(id).success) return { error: "Unable to save these notes." };

  const parsed = z.string().max(5000).safeParse(notes);
  if (!parsed.success) return { error: "Notes are too long." };

  const { data, error } = await supabase
    .from("job_applications")
    .update({ notes: notes.trim() || null, updated_at: new Date().toISOString() })
    .eq("id", id).eq("user_id", user.id)
    .select("id")
    .maybeSingle();
  if (error) return { error: safeActionError(error, "Unable to save these notes.") };
  if (!data) return { error: "That application no longer exists." };
  revalidatePath("/");
  revalidatePath("/applications");
  return {};
}

export async function saveHackathonNotes(
  id: string,
  notes: string
): Promise<ActionResult> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await getVerifiedUser(supabase);
  if (!user) return { error: "Your session has expired. Please sign in again." };
  if (!idSchema.safeParse(id).success) return { error: "Unable to save these notes." };

  const parsed = z.string().max(5000).safeParse(notes);
  if (!parsed.success) return { error: "Notes are too long." };

  const { data, error } = await supabase
    .from("hackathons")
    .update({ notes: notes.trim() || null, updated_at: new Date().toISOString() })
    .eq("id", id).eq("user_id", user.id)
    .select("id")
    .maybeSingle();
  if (error) return { error: safeActionError(error, "Unable to save these notes.") };
  if (!data) return { error: "That hackathon no longer exists." };
  revalidatePath("/");
  revalidatePath("/applications");
  return {};
}

/** "+ Add new" — persist a custom dropdown value scoped to user/section/field. */
export async function addDropdownOption(
  section: "jobs" | "hackathons",
  fieldName: string,
  value: string
): Promise<ActionResult> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await getVerifiedUser(supabase);
  if (!user) return { error: "Your session has expired. Please sign in again." };

  const parsedValue = z.string().trim().min(1).max(200).safeParse(value);
  if (!parsedValue.success) return { error: "Enter a value under 200 characters." };
  const trimmed = parsedValue.data;

  const allowedFieldsBySection: Record<"jobs" | "hackathons", Set<string>> = {
    jobs: new Set(["role_type", "location_mode", "source"]),
    hackathons: new Set(["type", "purpose", "theme_track", "mode", "source"]),
  };
  if (section !== "jobs" && section !== "hackathons") return { error: "Invalid dropdown section." };
  if (!allowedFieldsBySection[section].has(fieldName)) return { error: "Invalid dropdown field." };

  const { error } = await supabase.from("dropdown_options").insert({
    user_id: user.id,
    section,
    field_name: fieldName,
    value: trimmed,
  });
  // Duplicate (user_id, section, field_name, value) is fine — treat as success.
  if (error && error.code !== "23505") {
    return { error: safeActionError(error, "Unable to add that dropdown option.") };
  }
  revalidatePath("/applications");
  return {};
}
