# Loading UI Redesign Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace every loading indicator with production patterns: route skeletons, a thin top nav progress bar, compact inline spinners, and smooth reduced-motion-safe animation.

**Architecture:** A shared `Spinner` primitive replaces `LoadingBar` in controls. `NavLoader` loses the blurred veil and becomes a fixed 2px top bar over the content column. Each route gets a `loading.tsx` skeleton matching its real layout. Dynamic-import fallbacks and post-login/plan loaders use skeletons and the spinner.

**Tech Stack:** Next.js 16 App Router, React 19, Framer Motion, Tailwind, CSS in `app/globals.css`.

**Spec:** `docs/superpowers/specs/2026-12-16-loading-ui-design.md`

## Global Constraints

- Black monochrome tokens only: `#0B0B0B`, `#111111`, `#141414`, hairline `#1A1A1A`.
- Blur-in remains the only page entrance motion.
- Skeletons: exact heights, low contrast, `aria-busy` on region, `aria-hidden` on blocks, animation stops under `prefers-reduced-motion`.
- No artificial delay on real data; only delayed reveal (~120ms) and min visible (~320ms) for the top bar.

## Review Focus

- Mobile layout of each skeleton must not overflow or shift when real content arrives (card stacks with `pb-tabbar`).
- Reduced-motion users must see a static but visible indicator for spinner, skeleton, and top bar.
- Double-click on pending controls must not submit twice; buttons keep width.
- Navigation to the same URL must not show the top bar.
- Fast navigations (<120ms) must never flash the top bar.

---

### Task 1: Shared spinner + top progress bar primitives

**Files:**
- Create: `components/shared/spinner.tsx`
- Modify: `components/shared/loading-bar.tsx`
- Modify: `app/globals.css:380-457`

**Interfaces:**
- Produces: `Spinner({ className }: { className?: string })` — 14px default monochrome arc; `LoadingBar({ className, fixed }: { className?: string; fixed?: boolean })` — indeterminate bar, `fixed` renders top-of-column progress bar.

- [ ] **Step 1: Write `Spinner`**

```tsx
import { cn } from "@/lib/utils";
export function Spinner({ className }: { className?: string }) {
  return (
    <span aria-hidden="true" className={cn("spinner h-3.5 w-3.5", className)} />
  );
}
```

- [ ] **Step 2: Add `.spinner` CSS** next to `.loading-bar`:

```css
.spinner {
  display: inline-block;
  box-sizing: border-box;
  flex: 0 0 auto;
  border-radius: 9999px;
  border: 1.5px solid color-mix(in srgb, currentColor 22%, transparent);
  border-top-color: currentColor;
  animation: spinner-rotate 0.75s linear infinite;
}
@keyframes spinner-rotate { to { transform: rotate(360deg); } }
```

Under reduced motion: `.spinner { animation: none; border-top-color: currentColor; }` (the arc remains visible).

- [ ] **Step 3: Update `LoadingBar`** to support `fixed`:

```tsx
export function LoadingBar({ className, fixed }: { className?: string; fixed?: boolean }) {
  return (
    <span
      aria-hidden="true"
      className={cn("loading-bar h-1.5 w-32", fixed && "loading-bar-fixed", className)}
    />
  );
}
```

Add `.loading-bar-fixed { position: fixed; top: 0; left: 0; height: 2px; width: 100%; border-radius: 0; z-index: 60; background: transparent; }` and a child track using existing `::before` animation with a monochrome gradient. Check reduced-motion block makes `::before` full width static.

- [ ] **Step 4: Verify** `npm run build` passes and visual check via `npm run dev` on a control.

- [ ] **Step 5: Commit**

```bash
git add components/shared/spinner.tsx components/shared/loading-bar.tsx app/globals.css
git commit -m "feat: add spinner and top progress bar primitives"
```

### Task 2: NavLoader top bar

**Files:**
- Modify: `components/shell/nav-loader.tsx`

- [ ] **Step 1:** Remove the portal, `Box` measurement, `ResizeObserver`, scroll/resize listeners, and the blurred `motion.div`. Keep click capture, `beginNav`, pathname effect, timers (`APPEAR_AFTER = 120`, `MIN_VISIBLE = 320`, `WATCHDOG = 10_000`), and same-URL suppression.

- [ ] **Step 2:** Render inside `<main>`:

```tsx
return (
  <AnimatePresence>
    {visible && (
      <motion.div
        key="nav-bar"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        transition={{ duration: reducedMotion ? 0 : 0.15 }}
        className="pointer-events-none fixed inset-x-0 top-0 z-[70] md:left-[240px] lg:left-[256px]"
        role="status"
        aria-label="Loading"
        aria-busy="true"
      >
        <LoadingBar fixed className="h-0.5 w-full" />
      </motion.div>
    )}
  </AnimatePresence>
);
```

- [ ] **Step 3:** Ensure `begin()` is not triggered when clicking the active nav item (same pathname + search check already does this).

- [ ] **Step 4:** Run `npm run lint` and `npm run build`; confirm no unused imports/refs.

- [ ] **Step 5: Commit**

```bash
git add components/shell/nav-loader.tsx
git commit -m "refactor: thin top progress bar for navigation"
```

### Task 3: Replace LoadingBar with Spinner in controls

**Files:**
- Modify: `components/hub/notes-carousel.tsx` (replace `LoaderCircle animate-spin` with `<Spinner>`)
- Modify: `components/hub/tasks-panel.tsx`
- Modify: `components/hub/tracks-hero.tsx`
- Modify: `components/notes/note-grid.tsx` (`LoaderCircle` → `Spinner`)
- Modify: `components/notes/notes-view.tsx`
- Modify: `components/tracks/confirm-dialog.tsx`
- Modify: `components/tracks/import-track-modal.tsx`
- Modify: `components/tracks/phase-sheet.tsx`
- Modify: `components/tracks/reschedule-sheet.tsx`
- Modify: `components/tracks/step-sheet.tsx`
- Modify: `components/tracks/track-task-row.tsx`
- Modify: `components/tracks/up-next-card.tsx`

- [ ] **Step 1:** For each file, replace `LoadingBar` import with `Spinner` and replace usage:
  - Button icons (`confirm-dialog`, `phase-sheet`, `step-sheet`, `reschedule-sheet`, `import-track-modal`, `tracks-hero`, `up-next-card`): `<Spinner />` with same surrounding `Saving…`/`Deleting…`/`Shifting…` text.
  - Checkbox/compact (`tasks-panel`, `track-task-row`): `<Spinner className="h-3 w-3" />`.
  - Note privacy toggles: `<Spinner className="h-3.5 w-3.5" />` replacing `LoaderCircle`.
  - Remove unused imports.

- [ ] **Step 2:** Ensure pending buttons preserve width: `Spinner` width matches icon (14px / `h-3.5 w-3.5`).

- [ ] **Step 3:** Run `npm run lint` and `npm run build`.

- [ ] **Step 4: Commit**

```bash
git add components
git commit -m "refactor: use compact spinner for pending actions"
```

### Task 4: Route skeletons

**Files:**
- Create: `components/shared/skeleton.tsx` helper `Skeleton({ className }: { className?: string })` → `<div aria-hidden="true" className={cn("skeleton", className)} />`
- Create: `app/loading.tsx`
- Create: `app/tasks/loading.tsx`
- Create: `app/notes/loading.tsx`
- Create: `app/applications/loading.tsx`
- Create: `app/calendar/loading.tsx`
- Create: `app/tracks/loading.tsx`
- Modify: `app/tracks/[id]/loading.tsx` (use `Skeleton` helper, keep shapes)

- [ ] **Step 1:** For each route, mirror the real view's top-level structure inside `<PageTransition>`:
  - `app/loading.tsx` (hub): header greeting bar, attention strip row, hero card, two-column panels (tasks + applications), tracks panel, timeline card, notes carousel row. Each wrapped `aria-busy="true"` region.
  - `app/tasks/loading.tsx`: toolbar row (sort control) + 3 kanban column cards with 3 `h-16` rows each on desktop; stacked cards on mobile.
  - `app/notes/loading.tsx`: grid of 6 note cards with title/body skeleton lines.
  - `app/applications/loading.tsx`: tab bar + filter row + section with 5 table rows (`h-12`).
  - `app/calendar/loading.tsx`: glass-section card with month header and 5×7 grid of `h-16` cells.
  - `app/tracks/loading.tsx`: filter row + grid of 4 track cards.

- [ ] **Step 2:** Each `loading.tsx` exports default component and passes `aria-label="Loading <page>"` on the root.

- [ ] **Step 3:** Verify no horizontal overflow on mobile by matching `pb-tabbar` and grid classes used by real views.

- [ ] **Step 4:** Run `npm run build`.

- [ ] **Step 5: Commit**

```bash
git add app components/shared/skeleton.tsx
git commit -m "feat: add shape-matched route skeletons"
```

### Task 5: Dynamic imports + long-running loaders

**Files:**
- Modify: `components/tasks/tasks-view.tsx:41-49`
- Modify: `components/applications/applications-view.tsx:8-19`
- Modify: `components/shell/post-login-loader.tsx`
- Modify: `components/tracks/plan-generation-loader.tsx` (use `Spinner` ring? keep ring, ensure reduced motion; no change if already fine)

- [ ] **Step 1:** Replace dynamic `loading` text with a small skeleton form block (3 field rows using `Skeleton`) keeping `role="status"` and `aria-label`.
- [ ] **Step 2:** `PostLoginLoader` keeps full-screen black fade with the top `LoadingBar` or centered `Spinner`; ensure one animation only and release on first frame.
- [ ] **Step 3:** `npm run lint && npm run build && npm test`.
- [ ] **Step 4: Commit**

```bash
git add components
git commit -m "feat: skeleton fallbacks for dynamic forms"
```
