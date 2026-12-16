# Graph Report - Traqen  (2026-12-16)

## Corpus Check
- 174 files · ~108,755 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 7 file(s) not represented in the graph (top: (none) 4, .example 1, .ico 1)

## Summary
- 1162 nodes · 3131 edges · 47 communities (42 shown, 5 thin omitted)
- Extraction: 98% EXTRACTED · 2% INFERRED · 0% AMBIGUOUS · INFERRED: 77 edges (avg confidence: 0.91)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `01a64650`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- cn
- contract.ts
- hackathon-form.tsx
- calendar-timeline.tsx
- Mobile layout optimization — design
- tracks.ts
- attention-strip-render.cjs
- fixture.jsx
- stubs.jsx
- preview-learning-plan-request.cjs
- state-replay.cjs
- ref_node_assert
- browser.cjs
- dependencies
- nvidia.ts
- countdown-pill.test.cjs
- compilerOptions
- outline.ts
- package.json
- ref_node_test
- Smoothness optimization evidence
- select-theme.test.cjs
- smoke-plan-repeat.cjs
- track-card.test.cjs
- convertPastedTrack
- ref_node_fs
- components.json
- clsx
- ref_node_fs
- learning-plan-contract.test.cjs
- nvidia.test.cjs
- tailwind-merge
- track-plan.test.cjs
- proxy.ts
- scripts
- track-detail-view.tsx
- next.config.mjs
- tailwindcss
- Attention strip regressions
- postcss.config.mjs
- AGENTS.md
- import-track-modal.tsx
- Track create modes + background UX — design
- enrich.ts
- createClient
- eslint-config-next

## God Nodes (most connected - your core abstractions)
1. `cn()` - 88 edges
2. `react` - 63 edges
3. `createClient()` - 57 edges
4. `next` - 54 edges
5. `framer-motion` - 46 edges
6. `lucide-react` - 41 edges
7. `useMotionPreferences()` - 38 edges
8. `haptics` - 36 edges
9. `Spinner()` - 29 edges
10. `RouteView()` - 29 edges

## Surprising Connections (you probably didn't know these)
- `Task 4: Route skeletons` --references--> `Skeleton()`  [INFERRED]
  docs/superpowers/plans/2026-12-16-loading-ui-redesign.md → components/shared/skeleton.tsx
- `Task 5: Dynamic imports + long-running loaders` --references--> `PostLoginLoader()`  [INFERRED]
  docs/superpowers/plans/2026-12-16-loading-ui-redesign.md → components/shell/post-login-loader.tsx
- `Task 4: Feature views — phone reflow and 44px controls` --references--> `TaskCardBody()`  [INFERRED]
  docs/superpowers/plans/2026-12-16-mobile-layout-optimization.md → components/tasks/tasks-view.tsx
- `Task 1: Shell three-tier layout` --references--> `requestCreate()`  [INFERRED]
  docs/superpowers/plans/2026-12-16-mobile-layout-optimization.md → lib/create-bus.ts
- `Global Constraints` --references--> `generateNvidiaText()`  [INFERRED]
  docs/superpowers/plans/2026-12-16-track-create-modes-and-background-ui.md → lib/nvidia.ts

## Import Cycles
- None detected.

## Communities (47 total, 5 thin omitted)

### Community 0 - "cn"
Cohesion: 0.05
Nodes (82): ApplicationsView(), DetailGrid(), EmptyState(), HackathonForm, JobForm, NotesSection(), SortableHeader(), SortKey (+74 more)

### Community 1 - "contract.ts"
Cohesion: 0.19
Nodes (18): Server contract, importTrack(), isValidDateOnly(), dateOnlySchema, extractJsonObject(), generatedDatesAreInRange(), GeneratedTrackResult, isoDate (+10 more)

### Community 2 - "hackathon-form.tsx"
Cohesion: 0.06
Nodes (67): LoginContent(), LoginPage(), ExtensibleSelect(), DateField(), FormData, HackathonForm(), optionalNumber, schema (+59 more)

### Community 3 - "calendar-timeline.tsx"
Cohesion: 0.17
Nodes (23): CalendarDay, CalendarView(), EMPTY_EVENTS, EventRow(), formatCalendarDate(), WEEKDAYS, CalendarTimeline(), DayTimeline() (+15 more)

### Community 4 - "Mobile layout optimization — design"
Cohesion: 0.14
Nodes (13): Approaches considered, Changes, Goals, Hub (`components/hub/*`, `app/(app)/page.tsx`), Intent, Mobile layout optimization — design, Motion, Non-goals (+5 more)

### Community 5 - "tracks.ts"
Cohesion: 0.09
Nodes (24): ActionResult, consumedQuotaSchema, editableDateSchema, enrichOutline(), getLearningPlanQuota(), idSchema, itemFieldsSchema, itemPatchSchema (+16 more)

### Community 6 - "attention-strip-render.cjs"
Cohesion: 0.10
Nodes (33): assert, assertSelectedGroup(), buttons(), controlledElement(), groups, lane(), links(), mobileTab() (+25 more)

### Community 7 - "fixture.jsx"
Cohesion: 0.06
Nodes (41): AppLayout(), AuthBackground(), AuthCard(), LoadingBar(), AppSidebar(), MobileTabBar(), MobileTopBar(), CREATE_ROUTES (+33 more)

### Community 8 - "stubs.jsx"
Cohesion: 0.05
Nodes (11): NavCards(), Global Constraints, Mobile Layout Optimization Implementation Plan, Review Focus, Task 2: Shared form primitives — 16px mobile inputs and touch targets, Task 4: Feature views — phone reflow and 44px controls, Task 5: Tablet grids + loading skeletons parity, Task 6: Viewport test harness + full verification (+3 more)

### Community 9 - "preview-learning-plan-request.cjs"
Cohesion: 0.08
Nodes (21): { buildEnrichMessages }, { buildNvidiaRequestBody }, { buildOutlineMessages }, compact, compactMessages, enrich, enrichMessages, formInput (+13 more)

### Community 10 - "state-replay.cjs"
Cohesion: 0.09
Nodes (17): react-dom, assert, fs, jsxRuntime, loadWithState(), Module, path, propsText() (+9 more)

### Community 11 - "ref_node_assert"
Cohesion: 0.11
Nodes (16): assert, { buildCalendarEvents, groupByDate, sourceLabel }, emptyInput, loadTs, { test }, assert, { DataAccessError, requireQueryData }, loadTs (+8 more)

### Community 12 - "browser.cjs"
Cohesion: 0.07
Nodes (36): assert, baselineArg, bundle(), checksOnly, connect(), fs, http, loadConfig (+28 more)

### Community 13 - "dependencies"
Cohesion: 0.11
Nodes (18): dependencies, class-variance-authority@^0.7.1, framer-motion@^13.2.0, @hookform/resolvers@^3.10.0, lucide-react@^1.41.0, next@16.5.2, @radix-ui/react-label@^2.1.15, @radix-ui/react-slot@^1.3.3 (+10 more)

### Community 14 - "nvidia.ts"
Cohesion: 0.20
Nodes (14): abortableSleep(), buildNvidiaRequestBody(), configuredEffort(), configuredThinking(), generateNvidiaText(), isJsonModeRejection(), isTemplateRejection(), NvidiaRequestErrorCode (+6 more)

### Community 15 - "countdown-pill.test.cjs"
Cohesion: 0.12
Nodes (15): assert, { CountdownPill, countdownShowsDate }, fs, makeItem(), Module, path, React, renderRow() (+7 more)

### Community 16 - "compilerOptions"
Cohesion: 0.11
Nodes (18): compilerOptions, allowJs, esModuleInterop, incremental, isolatedModules, jsx, lib, module (+10 more)

### Community 17 - "outline.ts"
Cohesion: 0.12
Nodes (24): Task 1: Convert contract (`lib/tracks/convert.ts` + limits), addDaysISO(), DATE_LOCALE, daysUntil(), diffDaysISO(), parseDateOnly(), todayISO(), LearningPlanInput (+16 more)

### Community 18 - "package.json"
Cohesion: 0.14
Nodes (18): devDependencies, eslint@^9.39.5, postcss@^8, @types/node@^20, @types/react@^19.3.0, @types/react-dom@^19.3.0, typescript@^5, name (+10 more)

### Community 19 - "ref_node_test"
Cohesion: 0.10
Nodes (13): context, { paintAuthContours }, { performance }, samples, fs, path, ts, vm (+5 more)

### Community 20 - "Smoothness optimization evidence"
Cohesion: 0.13
Nodes (13): Checks and remaining gaps, Deterministic render-work results, Frame pacing: no universal 60 FPS claim, Login math and shared animation work, Scope and method, Smoothness optimization evidence, Checks, Deploy (+5 more)

### Community 21 - "select-theme.test.cjs"
Cohesion: 0.15
Nodes (11): assert, fs, Module, path, React, { renderToStaticMarkup }, root, { Select } (+3 more)

### Community 22 - "smoke-plan-repeat.cjs"
Cohesion: 0.14
Nodes (12): { buildEnrichMessages, mergeEnrichment, parseEnrichment }, { buildOutlineMessages, parseOutline }, fs, { generateNvidiaText }, input, { learningPlanInputSchema, trackSchema }, loadTs(), Module (+4 more)

### Community 23 - "track-card.test.cjs"
Cohesion: 0.13
Nodes (11): assert, componentPath, fs, Module, path, React, { renderToStaticMarkup }, root (+3 more)

### Community 24 - "convertPastedTrack"
Cohesion: 0.19
Nodes (16): Global Constraints, Review Focus, Task 2: Server action `convertPastedTrack`, Task 3: Modal mode picker + paste form, Task 4: Loader + background popup polish (desktop and mobile), Track Create Modes + Background UX Implementation Plan, Verification, consumeLearningPlanQuota() (+8 more)

### Community 25 - "ref_node_fs"
Cohesion: 0.18
Nodes (6): fs, assert, fs, path, root, { test }

### Community 26 - "components.json"
Cohesion: 0.15
Nodes (12): aliases, components, utils, rsc, $schema, style, tailwind, baseColor (+4 more)

### Community 28 - "ref_node_fs"
Cohesion: 0.14
Nodes (10): { execFileSync }, path, ts, assert, fs, migrations, path, root (+2 more)

### Community 29 - "learning-plan-contract.test.cjs"
Cohesion: 0.14
Nodes (11): assert, { buildConvertMessages, convertPlanInputSchema, parseConvertedTrack }, { buildEnrichMessages, mergeEnrichment, parseEnrichment, planEnrichmentBatches, ENRICHMENT_BATCH_STEPS }, { buildOutlineMessages, parseOutline }, enrichmentContext, input, { LEARNING_PLAN_LIMITS }, { learningPlanInputSchema, parseGeneratedTrack } (+3 more)

### Community 30 - "nvidia.test.cjs"
Cohesion: 0.20
Nodes (9): assert, fs, loadNvidia(), Module, { NvidiaRequestError, generateNvidiaText, buildNvidiaRequestBody }, path, root, { test } (+1 more)

### Community 32 - "track-plan.test.cjs"
Cohesion: 0.27
Nodes (9): {
  applyReschedule,
  buildPhaseProgress,
  focusTrack,
  moveWithinOrder,
  nextDueItem,
  nextStepByTrack,
  paceOf,
  reschedulePreview,
  upNextItem,
}, assert, loadTs, makeItem(), makePhase(), makeTrackFixture(), stepMap(), { test } (+1 more)

### Community 33 - "proxy.ts"
Cohesion: 0.33
Nodes (6): @supabase/ssr@^0.12.6, AUTH_PAGES, config, proxy(), redirectWithCookies(), @supabase/ssr

### Community 34 - "scripts"
Cohesion: 0.25
Nodes (8): scripts, build, dev, lint, preview:plan, start, test, test:viewports

### Community 35 - "track-detail-view.tsx"
Cohesion: 0.06
Nodes (90): HubTask, TasksPanel(), toastId(), HubTrackStep, TracksHero(), CountdownPill(), countdownShowsDate(), FormSheet() (+82 more)

### Community 36 - "next.config.mjs"
Cohesion: 0.33
Nodes (4): connectSrc, csp, nextConfig, scriptSrc

### Community 37 - "tailwindcss"
Cohesion: 0.33
Nodes (5): tailwindcss-animate@^1.0.7, tailwindcss@^3.4.1, tailwindcss, tailwindcss-animate, config

### Community 38 - "Attention strip regressions"
Cohesion: 0.40
Nodes (4): Attention strip regressions, Desktop selector contract, Local browser verification, Verification boundaries

### Community 45 - "import-track-modal.tsx"
Cohesion: 0.06
Nodes (48): metadata, raleway, RootLayout(), viewport, HubCard, icons, ServiceWorkerRegister(), getServerSnapshot() (+40 more)

### Community 46 - "Track create modes + background UX — design"
Cohesion: 0.20
Nodes (9): Intent, Mobile, Non-goals, Part 1 — Mode choice and paste conversion, Part 2 — Continue-in-background control + popup, Part 2b — Loader (`components/tracks/plan-generation-loader.tsx`), Part 2c — Popup (`components/tracks/learning-plan-background.tsx`), Track create modes + background UX — design (+1 more)

### Community 48 - "enrich.ts"
Cohesion: 0.15
Nodes (13): LearningPlanMessages, oneLine(), resourceUrlSchema, buildEnrichMessages(), EnrichedStep, enrichedStepSchema, ENRICHMENT_BATCH_STEPS, EnrichmentBatch (+5 more)

### Community 50 - "createClient"
Cohesion: 0.05
Nodes (67): GET(), PATCH(), ApplicationsLoading(), ApplicationsPage(), dynamic, maxDuration, CalendarLoading(), CalendarPage() (+59 more)

### Community 55 - "eslint-config-next"
Cohesion: 0.50
Nodes (3): config, eslint-config-next@^16.4.3, eslint-config-next

## Knowledge Gaps
- **5 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `react` connect `hackathon-form.tsx` to `cn`, `calendar-timeline.tsx`, `track-detail-view.tsx`, `attention-strip-render.cjs`, `fixture.jsx`, `stubs.jsx`, `state-replay.cjs`, `import-track-modal.tsx`, `dependencies`, `countdown-pill.test.cjs`, `createClient`, `package.json`, `select-theme.test.cjs`, `track-card.test.cjs`?**
  _High betweenness centrality (0.258) - this node is a cross-community bridge._
- **Should `cn` be split into smaller, more focused modules?**
  _Cohesion score 0.05201465201465202 - nodes in this community are weakly interconnected._
- **Why does `next` connect `createClient` to `cn`, `proxy.ts`, `hackathon-form.tsx`, `track-detail-view.tsx`, `calendar-timeline.tsx`, `tracks.ts`, `fixture.jsx`, `browser.cjs`, `import-track-modal.tsx`, `dependencies`, `package.json`?**
  _High betweenness centrality (0.172) - this node is a cross-community bridge._
- **Should `hackathon-form.tsx` be split into smaller, more focused modules?**
  _Cohesion score 0.05721003134796238 - nodes in this community are weakly interconnected._
- **Why does `cn()` connect `cn` to `hackathon-form.tsx`, `track-detail-view.tsx`, `calendar-timeline.tsx`, `fixture.jsx`, `import-track-modal.tsx`, `createClient`?**
  _High betweenness centrality (0.052) - this node is a cross-community bridge._
- **Should `Mobile layout optimization — design` be split into smaller, more focused modules?**
  _Cohesion score 0.14285714285714285 - nodes in this community are weakly interconnected._
- **Should `tracks.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.09333333333333334 - nodes in this community are weakly interconnected._