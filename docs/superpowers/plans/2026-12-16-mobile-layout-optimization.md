# Mobile Layout Optimization Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Optimize every Traqen screen for phones and tablets while preserving the existing black/white design and motion language.

**Architecture:** Extend the existing shell into three tiers (phone tab bar, tablet icon rail, desktop sidebar), harden shared primitives (16px mobile inputs, 44px touch targets, safe areas, sheet drag handle), then reflow hub and feature views for narrow phones and 2-column tablet grids. Add a CDP-based viewport check script driven by the existing test fixture.

**Tech Stack:** Next.js 16 App Router, TypeScript, Tailwind, Framer Motion, existing CDP test harness (`tests/performance/browser.cjs` pattern), Node `node:test` for pure unit checks.

**Spec:** `docs/superpowers/specs/2026-12-16-mobile-layout-optimization-design.md`

## Global Constraints

- Preserve the monochrome black/white theme, tokens in `app/globals.css`: background `#000000`, surface `#0A0A0A`, card `#111111`, hairline `#1F1F1F`, accent `#D4F24A`.
- Standard transition is blur-in (`lib/motion.ts`); do not introduce fade-up/y-slide; respect `prefers-reduced-motion`.
- Touch targets minimum 44×44px on touch devices (8px minimum gap).
- Inputs/textareas/selects render at ≥16px font on mobile (`text-base md:text-sm`) to stop iOS Safari zoom.
- Breakpoints: phone `<768px` (`md`), tablet `768–1023px` (`md` up to `lg-1`), desktop `≥1024px` (`lg`).
- No horizontal document overflow at 320px width on any view.
- No new runtime dependencies.
- Do not change nav destinations in `components/shell/nav-items.ts`.
- Existing comments not related to your change stay verbatim.

## Review Focus

- A 320px phone with a long unbroken task/company/track title: viewport must not scroll horizontally; text must wrap or truncate, never push layout wide.
- A tablet (768–1023px) in portrait and landscape: the shell must show a rail, not the phone tab bar, and grids must use 2 columns.
- A phone with a notch/home indicator (iOS Safari PWA): top bar content below status area, bottom bar clear of home indicator, modals/sheets padded above it.
- A keyboard open on mobile while editing a form: inputs at 16px do not trigger zoom; sheet body scrolls and footer stays reachable.
- Reduced-motion enabled: active tab pill/expansion animations are instant/no-op; no staged list entrance plays.

---

### Task 1: Shell three-tier layout

**Files:**
- Modify: `components/shell/app-sidebar.tsx`
- Modify: `components/shell/page-transition.tsx`
- Modify: `components/shell/mobile-tab-bar.tsx`
- Modify: `components/shell/mobile-top-bar.tsx`
- Modify: `app/globals.css` (nav/rail utilities if needed)

**Interfaces:**
- Consumes: `NAV_ITEMS`, `CREATE_ROUTES`, `isActiveRoute` from `components/shell/nav-items.ts`; `requestCreate`; `haptics`; `useMotionPreferences`.
- Produces: no new exports; shell classes `page-transition` + `mobile-tab-bar` visibility rules used by tests.

- [ ] **Step 1: Write the failing viewport check for shell tiers**

Add to `tests/performance/mobile-viewports.cjs` (created in Task 6) a shell assertion helper; for now add assertions in a standalone `node --test`-runnable pure check? No — this task's test is exercised by Task 6. Proceed with implementation and verify via the Task 6 script.

- [ ] **Step 2: Make `AppSidebar` an icon rail at `md` and full rail at `lg`**

Change `app-sidebar.tsx`:
- Root `aside`: `hidden md:flex md:w-16 md:shrink-0 md:flex-col lg:w-64`.
- Brand block: center logo in compact `h-20 w-20` at md, `h-16 w-auto` at lg; link `aria-label="Traqen home"`.
- Nav links: icon centered; label span `hidden lg:inline truncate`; add `title={label}` and `aria-label={label}`; row `min-h-11 justify-center lg:justify-start lg:gap-2.5`.
- Profile rail: render only at `lg` (`hidden lg:block`); below `lg`, render `<ProfileMenu />` in the rail bottom.
- Sidebar nav must not show labels at md — use `lg:` prefixes on label + `.nav-item` padding override (`md:justify-center lg:justify-start`).

- [ ] **Step 3: Update `PageTransition` gutters and bottom clearance**

`page-transition.tsx` main class becomes:
`relative min-w-0 flex-1 px-4 pb-tabbar pt-5 sm:px-5 md:px-6 md:pb-16 md:pt-8 lg:px-8`

- [ ] **Step 4: Upgrade `MobileTabBar` motion + touch behavior**

In `mobile-tab-bar.tsx`:
- Outer wrapper keeps `md:hidden` and safe area.
- Nav inner: `w-[calc(100%-1.5rem)] max-w-md` keep; each item `min-h-12`.
- Keep labels visible at all widths: remove `max-[360px]:hidden`; use `text-[10px]` and `truncate`.
- Active pill: add a `<motion.span layoutId="mobile-tab-active" ...>` absolutely positioned behind the active link (`-z-0`), links `relative z-10`; fallback reduced motion via `transition={reducedMotion ? { duration: 0 } : { type: "spring", stiffness: 420, damping: 34 }}`.
- Re-tap active item: on link click, if `active`, `window.scrollTo({ top: 0, behavior: reducedMotion ? "auto" : "smooth" })` and `preventDefault` not required for same route.
- Keep create `+` 44×44 (`h-11 w-11`), `shrink-0`.

- [ ] **Step 5: Polish `MobileTopBar`**

- Ensure `min-h-12`, `px-4`, safe-area top already applied via `.mobile-top-bar`; keep `md:hidden`. Add `aria-label="Traqen home"` on the logo link.

- [ ] **Step 6: Run build**

Run: `npm run build`
Expected: succeeds with no type errors.

- [ ] **Step 7: Commit**

```bash
git add components/shell/app-sidebar.tsx components/shell/page-transition.tsx components/shell/mobile-tab-bar.tsx components/shell/mobile-top-bar.tsx
git commit -m "feat(shell): three-tier navigation and mobile tab polish"
```

---

### Task 2: Shared form primitives — 16px mobile inputs and touch targets

**Files:**
- Modify: `components/ui/input.tsx`
- Modify: `components/ui/textarea.tsx`
- Modify: `components/ui/select.tsx`
- Modify: `components/tracks/fields.tsx`
- Modify: `components/shared/form-sheet.tsx`
- Modify: `components/shared/modal-shell.tsx`
- Modify: `components/hub/segmented-tabs.tsx`
- Modify: `app/globals.css`

**Interfaces:**
- Produces: base field classes use `text-base md:text-sm`; `ModalShell` sheet gets a drag handle; `.pill-btn`, `.nav-item`, `.segmented-tab` get touch sizing under `@media (pointer: coarse)`.

- [ ] **Step 1: Fix input font sizes**

- `components/ui/input.tsx`: change `text-sm` to `text-base md:text-sm`.
- `components/ui/textarea.tsx`: change `text-sm` to `text-base md:text-sm`.
- `components/ui/select.tsx`: trigger `text-base md:text-sm` (both `glass-input ... text-sm` occurrences on trigger and option popup keep option text size readable — options `text-base md:text-sm`).
- `components/tracks/fields.tsx`: the shared `inputClass` constant becomes `"... text-base md:text-sm ..."`.
- `components/shell/profile-rename-modal.tsx`: input already `text-foreground`; add `text-base md:text-sm` if `glass-input` alone.
- `components/tracks/import-track-modal.tsx`: any raw `<input>`/`<textarea>` with `text-sm` gets `text-base md:text-sm` (4 date inputs `h-10` also become `h-11 md:h-10`).
- `components/tracks/step-sheet.tsx`, `components/tracks/phase-sheet.tsx`, `components/tracks/reschedule-sheet.tsx`: raw inputs with `text-sm` → `text-base md:text-sm`; `h-10` → `h-11 md:h-10`.

- [ ] **Step 2: Coarse-pointer touch targets in `app/globals.css`**

Add inside `@layer components`:
```css
@media (pointer: coarse) {
  .pill-btn,
  .nav-item {
    min-height: 44px;
  }
  .segmented-tab {
    min-height: 44px;
    min-width: 44px;
    display: inline-flex;
    align-items: center;
    justify-content: center;
  }
  .tap-44 {
    position: relative;
  }
  .tap-44::after {
    content: "";
    position: absolute;
    inset: -8px;
  }
}
```
Use `.tap-44` only on elements with at least 8px free space around; for centered controls use explicit `h-11 w-11` instead.

- [ ] **Step 3: Update `SegmentedTabs`**

Add class `segmented-tab` to each tab button, keep `px-2 py-1` desktop sizing; text stays `text-2xs`.

- [ ] **Step 4: Sheet drag handle + mobile height**

In `components/shared/modal-shell.tsx`: when `variant === "sheet"`, render a handle div at top of content wrapper:
```tsx
{variant === "sheet" && (
  <div className="flex shrink-0 justify-center pt-2 pb-1" aria-hidden>
    <span className="h-1 w-10 rounded-full bg-white/20" />
  </div>
)}
```
Keep `max-h-[90dvh]`. Sheet wrapper padding bottom stays `pb-[env(safe-area-inset-bottom)]`.

In `components/shared/form-sheet.tsx`: body padding `px-4 pb-safe pt-4 sm:px-5 md:px-6 md:pb-6`.

- [ ] **Step 5: Run build + lint**

Run: `npm run build && npm run lint`
Expected: pass.

- [ ] **Step 6: Commit**

```bash
git add components/ui components/tracks components/shared components/shell/profile-rename-modal.tsx components/hub/segmented-tabs.tsx app/globals.css
git commit -m "feat(mobile): 16px inputs, coarse touch targets, sheet handle"
```

---

### Task 3: Hub mobile layout

**Files:**
- Modify: `components/hub/hub-header.tsx`
- Modify: `components/hub/tasks-panel.tsx`
- Modify: `components/hub/applications-panel.tsx`
- Modify: `components/hub/tracks-panel.tsx`
- Modify: `components/hub/tracks-hero.tsx`
- Modify: `components/hub/notes-carousel.tsx`
- Modify: `components/hub/calendar-timeline.tsx`
- Modify: `components/hub/attention-strip.tsx`

**Interfaces:**
- Produces: hub components render without horizontal overflow at 320px; quick actions grid at `<sm`; link targets ≥44px height on mobile.

- [ ] **Step 1: `HubHeader` quick actions**

Change action container to:
`grid w-full grid-cols-2 gap-2 sm:flex sm:w-auto sm:flex-wrap sm:items-center`
Each pill: `min-h-11 justify-center sm:min-h-0`; text: show `short` below `sm`, full `label` at `sm+` (existing pattern). Header wrapper `mb-5`.

- [ ] **Step 2: Hub panel header links + rows**

- In `tasks-panel.tsx`, `applications-panel.tsx`, `tracks-panel.tsx`:
  - "All tasks"/"All applications"/"All tracks" links: add `inline-flex min-h-11 items-center` and `-mr-2 px-2` so hit area is 44px, `text-2xs`.
  - Row links in applications/tracks: add `py-2` and `min-h-11 flex items-center` where they are single-line links.
  - Tasks rows already `h-11` checkbox; add `min-h-11` to `li`.
- In `tracks-hero.tsx`: buttons `h-10` → `h-11 md:h-10`; "Open track" link `inline-flex min-h-11 items-center -my-2`.

- [ ] **Step 3: `NotesCarousel` responsive card width + toggle target**

- Card wrapper: `w-[min(15rem,calc(100vw-3.5rem))] shrink-0 sm:w-64`.
- Privacy toggle button: `flex h-11 w-11 items-center justify-center -my-2 -mr-2` (replace `p-1 -mr-1`).
- Chevron link to `/notes`: `flex h-11 w-11 items-center justify-center rounded-field` (from `p-1`).

- [ ] **Step 4: `CalendarTimeline` chevron/arrow targets**

- Header link to `/calendar`: `flex h-11 w-11 items-center justify-center rounded-field`.
- Month nav buttons `‹`/`›`: `flex h-11 w-11 items-center justify-center`.
- Day timeline/WeekStrip/MonthGrid keep current mobile width; MonthGrid day cells ensure min `h-11` on mobile via existing `aspect-square` (cell width ≥ 44px at 320: container ~288/7 ≈ 41px; bump gap to `gap-0.5` and cell to `min-h-11 min-w-0`; ensure no overflow).

- [ ] **Step 5: `AttentionStrip` small controls**

- `Show fewer/Show N more` button already `min-h-11`.
- Mobile group tabs already `min-h-11`.
- Header has no other small controls; ensure `AttentionCard` link `min-h-11` (already content-sized).
- Empty all-clear section fine.

- [ ] **Step 6: Verify build**

Run: `npm run build`
Expected: pass.

- [ ] **Step 7: Commit**

```bash
git add components/hub
git commit -m "feat(hub): mobile-first header, panels and carousel targets"
```

---

### Task 4: Feature views — phone reflow and 44px controls

**Files:**
- Modify: `components/applications/applications-view.tsx`
- Modify: `components/tasks/tasks-view.tsx`
- Modify: `components/notes/notes-view.tsx`
- Modify: `components/notes/note-grid.tsx`
- Modify: `components/calendar/calendar-view.tsx`
- Modify: `components/tracks/tracks-view.tsx`
- Modify: `components/tracks/track-card.tsx`
- Modify: `components/tracks/track-detail-view.tsx`
- Modify: `components/tracks/phase-list.tsx`
- Modify: `components/tracks/track-phase-stepper.tsx`
- Modify: `components/shared/notes-inline.tsx`

**Interfaces:**
- Produces: all view controls ≥44px on mobile; no overflow at 320px; filters scroll/wrap cleanly.

- [ ] **Step 1: ApplicationsView**

- Tabs buttons: add `min-h-11` (currently `py-2`).
- Mobile card expand button already `min-h-11`.
- Status select full width on mobile (already `w-full md:w-44`).
- DetailGrid `sm:grid-cols-2` fine.
- Desktop edit/toggle row inside expanded panel: `Edit full details` `h-9` → `min-h-11 sm:h-9`? Keep desktop `h-9`, add `min-h-11` only under md via `h-11 md:h-9`.

- [ ] **Step 2: TasksView**

- Sort row: wrap; make `mb-3 flex flex-wrap items-center justify-end gap-2`. Sort option buttons add `min-h-11 md:min-h-0 md:py-1.5` and `px-3`. Sort direction button `h-9 w-9` → `h-11 w-11 md:h-9 md:w-9`.
- Mobile accordion status switch pills already `min-h-11`; desktop switch buttons keep.
- Empty-state buttons `h-10` → `h-11 md:h-10`.
- `TaskCardBody` edit button already `h-11 w-11`.

- [ ] **Step 3: NotesView + NoteGrid**

- `notes-view.tsx`: color dot buttons already `h-11 w-11`; Pin label `min-h-11`; note modal header close `h-11 w-11`; mobile bottom buttons use `Button size="lg"` (`h-11`). Modal container: use `px-4 md:px-6` on header/body/footer for 320px; title input `text-base md:text-sm` (Input base already changed).
- `note-grid.tsx`: columns `columns-1 gap-3 sm:columns-2 lg:columns-3` (change `gap-3.5` → `gap-3`, `mb-3.5` → `mb-3`); tiles `min-h-32` keep; privacy button already `h-11 w-11`.

- [ ] **Step 4: CalendarView**

- Month header controls already `h-11 w-11`; Today button `min-h-11`.
- Header layout at 320px: title `text-base`, controls `gap-1 sm:gap-1.5`; ensure no wrap overflow.
- Mobile selected-day panel `mt-4`; EventRow link add `min-h-11`.
- Day cells `min-h-[52px]` fine.
- Legend wraps.

- [ ] **Step 5: TracksView**

- Filter and sort groups: wrap on small phones. Container `mb-4 flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between`. Each group `w-full sm:w-auto overflow-x-auto no-scrollbar` with inner `inline-flex min-w-max`.
- Buttons: add `min-h-11 md:min-h-0 md:py-1.5` and `px-3`; keep `text-xs`.
- Empty-state create button `h-10` → `h-11 md:h-10`.
- Grid `grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3` keep.

- [ ] **Step 6: TrackCard delete button**

- Increase hit area: `focus-ring absolute bottom-1 right-1 flex h-11 w-11 items-center justify-center rounded-field ...` (icon unchanged `h-3.5 w-3.5`); card `pb-11` remains enough.

- [ ] **Step 7: TrackDetailView + phase list + stepper**

- Back link "All tracks": `inline-flex min-h-11 items-center ... -my-2` (padding keeping layout).
- Catch up button `min-h-9` → `min-h-11 md:min-h-9`.
- `phase-list.tsx` edit phase button `h-9 w-9` → `h-11 w-11`; keep `-mr-1` adjusted to `-mr-2`.
- `track-phase-stepper.tsx`: node `py-1.5` → `min-h-11` inner validation; circle `h-8 w-8` visual keep but button min-height 44 (node includes label already >44px).
- `notes-inline.tsx`: save/cancel buttons `h-9` → `h-11 md:h-9`; edit icon button `p-1.5` → `flex h-11 w-11 items-center justify-center`.

- [ ] **Step 8: Build + lint**

Run: `npm run build && npm run lint`
Expected: pass.

- [ ] **Step 9: Commit**

```bash
git add components/applications components/tasks components/notes components/calendar components/tracks components/shared/notes-inline.tsx
git commit -m "feat(views): mobile-first reflow and 44px touch targets"
```

---

### Task 5: Tablet grids + loading skeletons parity

**Files:**
- Modify: `app/(app)/loading.tsx`
- Modify: `app/(app)/applications/loading.tsx`
- Modify: `app/(app)/tasks/loading.tsx`
- Modify: `app/(app)/notes/loading.tsx`
- Modify: `app/(app)/calendar/loading.tsx`
- Modify: `app/(app)/tracks/loading.tsx`
- Modify: `components/hub/nav-cards.tsx` (if still used)

**Interfaces:**
- Produces: skeletons mirror new responsive padding; tablet grid classes match views.

- [ ] **Step 1: Audit loading skeletons**

- Read each `loading.tsx`; ensure outer spacing matches `px-4 sm:px-5 md:px-6 lg:px-8` (skeletons render inside main which owns padding, so only internal grids need updating).
- Update any grid inside skeletons to match view responsive classes (e.g. tracks loading grid `grid-cols-1 md:grid-cols-2 xl:grid-cols-3`; notes skeleton `columns-1 sm:columns-2 lg:columns-3`).
- `NavCards` grid: `grid-cols-1 sm:grid-cols-2 lg:grid-cols-4` only if component still referenced; otherwise skip.

- [ ] **Step 2: Build**

Run: `npm run build`
Expected: pass.

- [ ] **Step 3: Commit**

```bash
git add "app/(app)"
git commit -m "feat(loading): keep skeletons aligned with mobile/tablet grids"
```

---

### Task 6: Viewport test harness + full verification

**Files:**
- Create: `tests/performance/mobile-viewports.cjs`
- Modify: `tests/performance/fixture.jsx`
- Modify: `tests/performance/stubs.jsx` (only if shell imports need stubs)
- Modify: `package.json` (add script `test:viewports`)
- Create: `tests/mobile-viewport-rules.test.cjs` (pure assertions on CSS/source contracts runnable via `npm test`)

**Interfaces:**
- Produces: `npm run test:viewports` exits 0 when all checks pass; prints per-viewport table.

- [ ] **Step 1: Add shell fixture section**

In `tests/performance/fixture.jsx`, add import `PageTransition` from `../../components/shell/page-transition` and section `shell-full`:
```jsx
{section === "shell-full" && <PageTransition><div className="h-[2000px]" /></PageTransition>}
```
`stubs.jsx` `usePathname` returns `"/notes"`; add optional `window.__pathname` fallback: `export const usePathname = () => (typeof window !== "undefined" && window.__pathname) || "/notes";`

- [ ] **Step 2: Add pure contract test**

`tests/mobile-viewport-rules.test.cjs` using `node:test`:
- reads `app/globals.css`; asserts `@media (pointer: coarse)` block contains `.pill-btn` and `.nav-item` `min-height: 44px`; asserts `::view-transition` rules unchanged (`route-in` present).
- reads `components/shell/mobile-tab-bar.tsx`; asserts `md:hidden` present, `layoutId` active indicator present, label span does not contain `max-[360px]:hidden`.
- reads `components/shell/app-sidebar.tsx`; asserts `lg:inline` label class and `md:w-16` rail class.
- reads `components/ui/input.tsx`; asserts `text-base md:text-sm`.
- reads `components/shared/modal-shell.tsx`; asserts sheet handle markup (`rounded-full bg-white/20`).

Run: `node --test tests/mobile-viewport-rules.test.cjs`
Expected: PASS after Tasks 1–4 (will fail before).

- [ ] **Step 3: Build CDP viewport checker**

Create `tests/performance/mobile-viewports.cjs` modeled on `browser.cjs` `connect()`/`bundle()`/fixture server:
- Reuse `bundle` from `browser.cjs` pattern: import functions or duplicate minimal copy (simpler: export `bundle`/`connect` from a shared module? Keep duplicate minimal code to avoid touching existing harness).
- Viewports:
  `[{name:"320",width:320,height:568,mobile:true},{name:"360",width:360,height:740,mobile:true},{name:"375",width:375,height:812,mobile:true},{name:"390",width:390,height:844,mobile:true},{name:"414",width:414,height:896,mobile:true},{name:"768",width:768,height:1024,mobile:false},{name:"820",width:820,height:1180,mobile:false},{name:"1024",width:1024,height:768,mobile:false}]`
- Set device metrics via CDP `Emulation.setDeviceMetricsOverride` with `mobile` flag and `screenWidth/Height`; also `Emulation.setTouchEmulationEnabled {enabled: mobile}` so `pointer: coarse` media matches (CDP: `Emulation.setEmitTouchEventsForMouse` not required; `Emulation.setTouchEmulationEnabled` flips pointer media).
- Sections: `hub` (render full hub fixture? existing `hub` only has three panels; extend fixture with shell-full + reuse existing view sections `applications`, `tasks`, `notes`, `calendar`, `tracks`, `track-detail`, `hub`).
- For each section × viewport:
  - navigate (`?section=...`), wait `window.fixtureReady`, wait 400ms.
  - `overflow`: `document.documentElement.scrollWidth > innerWidth + 1` → fail with list of offending elements (`[...document.querySelectorAll('*')].filter(el => el.getBoundingClientRect().right > innerWidth + 1)` first 5 tags).
  - `inputFont`: all visible `input:not([type=hidden]), textarea, select, button[aria-haspopup=listbox]` with computed `fontSize < 16` when viewport `<768` → fail (only for form controls; skip buttons without text input).
  - `targets`: all visible `button, a[href], [role=button], [role=tab], [role=menuitem]` where computed display visible; skip links inside prose (`p a`)? Simpler: enforce on `button`, `[role=button]`, `[role=tab]`, `[role=menuitem]`, and `nav a`; require `width >= 44 && height >= 44` OR element has a `.tap-44` ancestor? Enforce on `button` + `[role=button]` + `[role=tab]` + `[role=menuitem]` + bottom nav links. Known exemptions: explicit list of desktop-only selectors or aria-labels that are large targets? Keep strict and fix failures in Tasks 1–4; if a control legitimately fails (e.g. inline text action), add `data-compact-hit` attribute exempt.
  - shell tier: at `<768` expect `.mobile-tab-bar-shell` visible and `aside` hidden; at `≥768` expect `aside` visible and tab bar hidden.
- Exit non-zero with readable summary per failure; success prints table.

- [ ] **Step 4: Add npm script and run**

`package.json` scripts add: `"test:viewports": "node tests/performance/mobile-viewports.cjs"`.
Run: `npm run test:viewports`
Expected: all 7 sections × 8 viewports pass (fix any failures found by editing the owning component, then re-run).

- [ ] **Step 5: Full verification**

Run:
```powershell
npm test
npm run lint
npm run build
npm run test:viewports
```
Expected: all pass.

- [ ] **Step 6: Commit**

```bash
git add tests/performance/mobile-viewports.cjs tests/performance/fixture.jsx tests/performance/stubs.jsx tests/mobile-viewport-rules.test.cjs package.json
git commit -m "test(mobile): viewport checks across phones and tablets"
```

---

### Task 7: Graph refresh + final review

- [ ] **Step 1: Update graph**

Run: `graphify update .`
Expected: completes without API cost errors.

- [ ] **Step 2: Verify git status clean of accidental artifacts**

Run: `git status --short`
Expected: only intended files + `graphify-out` changes.

- [ ] **Step 3: Commit remaining graph changes**

```bash
git add graphify-out
git commit -m "chore(graph): refresh knowledge graph"
```
