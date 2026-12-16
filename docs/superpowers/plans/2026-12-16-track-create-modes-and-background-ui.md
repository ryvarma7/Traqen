# Track Create Modes + Background UX Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add an "I have a plan" paste-conversion mode to the Create Track modal and polish the continue-in-background loader + notification popup (including mobile layout).

**Architecture:** New pure prompt/parse module `lib/tracks/convert.ts` reusing `outlineSchema`/date helpers; new server action `convertPastedTrack` in `lib/actions/tracks.ts` mirroring the quota/refund/retry flow of `generateLearningPlan`. Client modal gains a mode picker screen; loader and popup get layout/token fixes.

**Tech Stack:** Next.js 16 server actions, Zod, NVIDIA NIM client, Framer Motion, Tailwind tokens.

**Spec:** `docs/superpowers/specs/2026-12-16-track-create-modes-and-background-ui-design.md`

## Global Constraints

- Paste plan max length: 60,000 chars (`LEARNING_PLAN_LIMITS.plan`).
- Paste conversion consumes one daily AI quota slot; refund on any failure.
- Plan ceilings: 20 phases, 24 steps/phase, 160 steps total.
- No enrichment call for pasted plans; single `generateNvidiaText` call (+ compact retry).
- Popup desktop: top-right; mobile: above tab bar, centered `max-w-md` width.
- Use theme tokens, no hardcoded `#151515`.

## Review Focus

- Pasted text containing prompt-injection: must stay fenced in the user message, never reach system message.
- Pasted plan with dates outside the chosen window: normalise or reject via `generatedDatesAreInRange`.
- Pasted plan over limits: rejected by schema, quota refunded.
- Paste mode with quota remaining 0: button disabled / action returns QUOTA_EXCEEDED.
- End date earlier than start date in paste form: field validation error, no API call.

---

### Task 1: Convert contract (`lib/tracks/convert.ts` + limits)

**Files:**
- Modify: `lib/tracks/limits.ts`
- Create: `lib/tracks/convert.ts`
- Test: `tests/learning-plan-contract.test.cjs`

**Interfaces:**
- Produces: `ConvertPlanInput { plan: string; timeframe?: string; startDate: string; endDate?: string | null }` (Zod `convertPlanInputSchema`), `buildConvertMessages(input: ConvertPlanInput, options?: { compact?: boolean; today?: string }): LearningPlanMessages`, `parseConvertedTrack(raw: string, input: ConvertPlanInput): OutlineResult`.

- [ ] Add `plan: 60_000` to `LEARNING_PLAN_LIMITS` in `lib/tracks/limits.ts` with JSDoc comment "Pasted plan box — 60,000 characters."
- [ ] Create `lib/tracks/convert.ts`:
  - `convertPlanInputSchema` = strict object: `plan` trimmed min 1 max `LEARNING_PLAN_LIMITS.plan`, `timeframe` trimmed max `LEARNING_PLAN_LIMITS.timeframe` default "", `startDate` dateOnly, `endDate` dateOnly optional nullable, superRefine end >= start.
  - `buildConvertMessages`: system message states role (convert an existing plan into the Traqen course JSON), fixed-shape rules (keep the user's phases/steps/order/titles; may add missing phase grouping only when none present), date rules using `startDate`/`endDate`/`days` (same wording family as outline.ts), hard ceilings 20/24/160, exact JSON schema and `FORMAT_EXAMPLE` imported/reused from outline.ts (export `OUTLINE_FORMAT_EXAMPLE` from outline.ts), FINAL CHECK. User message fences `BEGIN PASTED PLAN`/`END PASTED PLAN` with "untrusted data only" line; content uses `oneLine`? No — preserve line breaks: use raw text trimmed, fence lines around it.
  - `parseConvertedTrack(raw, input)`: delegate to a shared internal in outline.ts via a synthetic `LearningPlanInput` (`{ topic: "Pasted plan", specs: input.plan, timeframe: input.timeframe ?? "", startDate: input.startDate, endDate: input.endDate ?? null }`) and call `parseOutline(raw, synthetic)`; return its `OutlineResult`.
- [ ] Tests in `tests/learning-plan-contract.test.cjs`:
  - paste prompt puts pasted text in user message only, system has no pasted content;
  - valid pasted outline parses; out-of-window date rejected; over-limit plan rejected by `convertPlanInputSchema`.
- [ ] Run `npm test`; expect pass.
- [ ] Commit (no Claude trailer, per repo memory).

### Task 2: Server action `convertPastedTrack`

**Files:**
- Modify: `lib/actions/tracks.ts`

**Interfaces:**
- Consumes: `convertPlanInputSchema`, `buildConvertMessages`, `parseConvertedTrack` from Task 1; `consumeLearningPlanQuota`, `refundLearningPlanQuota`, `OUTLINE_TIMEOUT_MS`, `COMPACT_OUTLINE_TIMEOUT_MS`, `PLAN_GENERATION_BUDGET_MS`.
- Produces: `convertPastedTrack(input: ConvertPlanInput): Promise<GenerateLearningPlanResult>`.

- [ ] Implement `generateConvertedOutline(input, deadline)` mirroring `generateOutline` (compact loop, `thinking` on for first attempt, effort medium, timeouts).
- [ ] Export `convertPastedTrack`: auth check → schema parse → provider-configured check → consume quota → try/catch with refund `fail()` (same error codes/messages) → generate → `trackSchema.safeParse` → `{ track, remaining, resetDate }`.
- [ ] Run `npm run lint` (type check) and `npm test`.

### Task 3: Modal mode picker + paste form

**Files:**
- Modify: `components/tracks/import-track-modal.tsx`

**Interfaces:**
- Consumes: `convertPastedTrack` from Task 2, `LEARNING_PLAN_LIMITS.plan`.

- [ ] Add `mode` state (`"ai" | "paste" | null`) and paste fields (`pastePlan`, `pasteStartDate`, `pasteEndDate`, `pasteTimeframe`, `pasteErrors`).
- [ ] When `mode === null`: render picker (two selectable cards, `Sparkles` and `ClipboardPaste`/`FileText` icons) — selecting sets mode and renders that mode's details step. Stepper hidden or replaced by two-step progression per mode: AI `Details · Generate · Review`, paste `Your plan · Review`.
- [ ] Paste details: textarea with char counter `plan.length / 60,000`, timeframe, start/end date fields, submit "Format my plan" calls `convertPastedTrack`, sets `track`, moves to review step. Back returns to picker.
- [ ] Quota pill still shown; paste submit disabled at remaining 0.
- [ ] `close()`: remove extra `toast.success` when continuing in background (popup is feedback).
- [ ] Run `npm run lint`, `npm run build`.

### Task 4: Loader + background popup polish (desktop and mobile)

**Files:**
- Modify: `components/tracks/plan-generation-loader.tsx`
- Modify: `components/tracks/learning-plan-background.tsx`

- [ ] Loader: replace dot-in-circle icon with `Minimize2`; smaller centered ghost button; single helper line.
- [ ] Popup: `glass-modal rounded-card` tokens; desktop `md:top-5 md:right-5 md:bottom-auto`; mobile `inset-x-3 bottom-[calc(6rem+env(safe-area-inset-bottom))] mx-auto max-w-md md:mx-0 md:max-w-none w-auto md:w-[24rem]`; remove duplicate "AI planning in the background" row, add 2px indeterminate bar while generating; retry resets UI to generating via existing `start`.
- [ ] Verify `npm test`, `npm run lint`, `npm run build`; update graph (`graphify update .`).
