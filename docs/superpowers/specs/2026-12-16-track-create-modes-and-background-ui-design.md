# Track create modes + background UX — design

Date: 2026-12-16

## Intent

Two changes to the learning-track creation flow:

1. Let the learner choose how to start: let the AI build a plan from a short
   brief (current behaviour), or paste a plan they already have and let the AI
   convert it into the Traqen track format.
2. Clean up the "continue in background" control and its notification popup.
   They currently feel rough and the desktop popup collides with the floating
   "+" button.

Both paths consume one daily AI plan quota slot (5 per UTC day); the user
confirmed paste-conversion counts as an AI plan.

## Part 1 — Mode choice and paste conversion

### UI flow (`components/tracks/import-track-modal.tsx`)

- New step 0 "How do you want to start?" with two selectable cards:
  - **AI-assisted plan** — Traqen designs the course from a topic, specs,
    time frame and dates.
  - **I have a plan** — paste existing notes/syllabus/outline; AI formats it.
- Selecting a mode advances to that mode's details step. The stepper chips
  become the mode's own steps:
  - AI: `Details → Generate → Review`
  - Paste: `Your plan → Review` (conversion step uses the same generating
    loader).
- Back from details returns to the mode picker.
- Paste form fields: **Your plan** textarea (required, up to 60,000 chars,
  counter), **Start date** (required, default today), **End date** (optional,
  must be >= start), **Time frame** (optional, same limit as AI form).
- Paste path does not call the background job provider; single server action
  call, no enrichment stage, same loader on step 1.

### Server contract

- New pure module `lib/tracks/convert.ts`:
  - `buildConvertMessages(input)` returns `LearningPlanMessages` in the same
    system/user split as outline.ts. System message holds the contract
    (preserve the pasted structure, titles and order; return the outline
    JSON schema; hard ceilings 20 phases / 24 steps per phase / 160 total;
    schedule every step inside the start/end window). User message fences
    the pasted plan as untrusted plain text.
  - `parseConvertedTrack(raw, input)` reuses `outlineSchema` +
    `normalizeGeneratedDates` + `generatedDatesAreInRange` from
    `lib/tracks/outline.ts` (export the schema helper) and maps objective to
    `description`, `resource_url: null` — same shape as `parseOutline`.
  - Dates: planner assigns dates from the form's window and the pasted
    content (user chose "do what is best"); if the pasted text has dates the
    prompt asks to respect them when they fall inside the window, otherwise
    spread steps evenly.
- New server action `convertPastedTrack(input: { plan: string; startDate:
  string; endDate?: string | null; timeframe?: string })` in
  `lib/actions/tracks.ts`:
  - Auth + Zod validation (plan 1–60,000 chars; dates valid; end >= start).
  - Same quota flow as `generateLearningPlan`: fail before consuming when
    provider unconfigured; consume quota RPC; refund on any failure.
  - One `generateNvidiaText` call (reasoning on, effort medium, same
    timeouts as outline 160 s inside a 225 s budget; compact retry with
    reasoning off once if invalid/truncated).
  - Final `trackSchema` validation. Returns `{ track, remaining, resetDate }`
    same shape as `GenerateLearningPlanResult`.
- `LEARNING_PLAN_LIMITS`: add `plan: 60_000`.
- Prompt into `lib/actions/tracks.ts` reuses the outline constants; new
  action shares `generateOutline`-style retry helper.

## Part 2 — Continue-in-background control + popup

### Mobile

- The background popup on mobile sits **above the floating tab bar**, inside
  the layout instead of floating over page content: `fixed inset-x-3
  bottom-[calc(6rem+env(safe-area-inset-bottom))]` keeps it clear of the
  `z-40` tab bar, with `mb-0` and matching `mx-auto max-w-md` width so it
  aligns with the bar's width. It stays visible across the `/tracks` screen
  only as a notification; no full-width flash.
- Popup card is a single compact row: status icon, title/body, one action;
  spacing `p-3.5`, `rounded-card`.
- Loader on mobile is full-width within the sheet, button stays 44px tap.

### Part 2b — Loader (`components/tracks/plan-generation-loader.tsx`)

- Status copy stays. Replace the large full-width outline button and the
  duplicate helper sentence with a compact centered ghost button, 44px
  min height, label **"Continue in background"** with a `Minimize2`
  lucide icon; one short helper line under it
  ("We'll notify you here when it's ready.").
- Remove the dot-in-circle pseudo-icon; keep monochrome tokens.

### Part 2c — Popup (`components/tracks/learning-plan-background.tsx`)

- Position: mobile keeps `bottom-[calc(6rem+env(safe-area-inset-bottom))]`;
  desktop moves to **top-right** (`md:top-5 md:right-5 md:bottom-auto`)
  so it never covers `FabPlus` (`bottom-6 right-6`).
- Replace hardcoded `bg-[#151515]` and faucet border with theme tokens
  (`glass-modal` + `rounded-card`) matching the design tokens.
- Remove the redundant "AI planning in the background" status row; the
  title + body already say it. Show a thin indeterminate progress bar when
  generating instead.
- Drop the extra `toast.success` in `import-track-modal.tsx` `close()` when
  a background job starts — the popup appearing is the feedback.
- Retry: clicking "Try again" resets popup to generating state immediately
  (provider already sets job status via `start`).
- Add `key` by job id+status already present; keep blur-in motion.

## Non-goals

- No manual JSON editor in the modal (import path stays `importTrack`).
- No change to quota limit or RLS.
- No enrichment call for pasted plans.

## Verification

- `npm test` (add tests for `buildConvertMessages`/`parseConvertedTrack`
  contract and limits), `npm run lint`, `npm run build`.
- Manual: dev server — create both modes, background continue, popup
  position desktop/mobile.
