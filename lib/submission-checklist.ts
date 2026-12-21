/** Canonical hackathon submission checklist. Pure module — safe to import
 *  from both client components and server actions. */
export type ChecklistItem = {
  key: string;
  label: string;
  description?: string;
};

export const HACKATHON_CHECKLIST: readonly ChecklistItem[] = [
  {
    key: "repo_public",
    label: "Repository is public",
    description: "Code is pushed and the repo visibility is set to public.",
  },
  {
    key: "demo_video",
    label: "Demo video recorded",
    description: "A short walkthrough of the project is uploaded.",
  },
  {
    key: "writeup",
    label: "Devpost/writeup submitted",
    description: "Project description and submission form are complete.",
  },
  {
    key: "screenshots",
    label: "Screenshots included",
    description: "Key screens are captured in the writeup.",
  },
  {
    key: "tools_credited",
    label: "Tools/APIs credited",
    description: "Every API, library and tool used is listed.",
  },
  {
    key: "rules_read",
    label: "Rules and eligibility checked",
    description: "Eligibility, team size and submission rules were reviewed.",
  },
  {
    key: "ai_usage",
    label: "AI usage disclosed",
    description: "AI assistance is declared where the rules require it.",
  },
] as const;

const CHECKLIST_KEYS = new Set(HACKATHON_CHECKLIST.map((item) => item.key));

export type SubmissionChecklist = Record<string, boolean>;

/** Keeps only known checklist keys with boolean values. Unknown keys are dropped. */
export function sanitizeChecklist(input: unknown): SubmissionChecklist {
  const out: SubmissionChecklist = {};
  if (!input || typeof input !== "object" || Array.isArray(input)) return out;
  for (const [key, value] of Object.entries(input as Record<string, unknown>)) {
    if (CHECKLIST_KEYS.has(key)) out[key] = Boolean(value);
  }
  return out;
}

/** Progress over the canonical checklist items only. */
export function checklistProgress(
  checklist: Record<string, boolean> | null | undefined
): { done: number; total: number; percent: number } {
  const total = HACKATHON_CHECKLIST.length;
  const done = HACKATHON_CHECKLIST.reduce(
    (count, item) => count + (checklist?.[item.key] === true ? 1 : 0),
    0
  );
  return { done, total, percent: total === 0 ? 0 : Math.round((done / total) * 100) };
}
