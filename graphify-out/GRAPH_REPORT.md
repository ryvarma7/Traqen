# Graph Report - Traqen  (2026-12-16)

## Corpus Check
- 168 files · ~103,867 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 7 file(s) not represented in the graph (top: (none) 4, .example 1, .ico 1)

## Summary
- 1104 nodes · 3068 edges · 55 communities (51 shown, 4 thin omitted)
- Extraction: 98% EXTRACTED · 2% INFERRED · 0% AMBIGUOUS · INFERRED: 60 edges (avg confidence: 0.9)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `a4934d85`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- applications-view.tsx
- TasksView
- hackathon-form.tsx
- calendar-timeline.tsx
- attention-strip.tsx
- tracks.ts
- attention-strip-render.cjs
- PageTransition
- stubs.jsx
- preview-learning-plan-request.cjs
- state-replay.cjs
- ref_node_assert
- browser.cjs
- dependencies
- nvidia.ts
- countdown-pill.test.cjs
- compilerOptions
- contract.ts
- package.json
- ref_node_test
- Smoothness optimization evidence
- select-theme.test.cjs
- smoke-plan-repeat.cjs
- track-card.test.cjs
- convertPastedTrack
- username/route.ts
- components.json
- fixture.jsx
- ref_node_fs
- learning-plan-contract.test.cjs
- nvidia.test.cjs
- layout.tsx
- track-plan.test.cjs
- proxy.ts
- scripts
- track-detail-view.tsx
- next.config.mjs
- tailwindcss
- Attention strip regressions
- next
- postcss.config.mjs
- AGENTS.md
- framer-motion
- notes-view.tsx
- import-track-modal.tsx
- Track create modes + background UX — design
- cn
- enrich.ts
- app/page.tsx
- createClient
- learning-plan-background.tsx
- auth-background.tsx
- calendar/page.tsx
- Loading UI redesign

## God Nodes (most connected - your core abstractions)
1. `cn()` - 88 edges
2. `react` - 62 edges
3. `createClient()` - 57 edges
4. `next` - 53 edges
5. `framer-motion` - 49 edges
6. `lucide-react` - 42 edges
7. `useMotionPreferences()` - 41 edges
8. `haptics` - 36 edges
9. `PageTransition()` - 34 edges
10. `Spinner()` - 29 edges

## Surprising Connections (you probably didn't know these)
- `Files` --references--> `LoadingBar()`  [INFERRED]
  docs/superpowers/specs/2026-12-16-loading-ui-design.md → components/shared/loading-bar.tsx
- `Task 2: NavLoader top bar` --references--> `beginNav()`  [INFERRED]
  docs/superpowers/plans/2026-12-16-loading-ui-redesign.md → components/shell/nav-loader.tsx
- `Task 5: Dynamic imports + long-running loaders` --references--> `PostLoginLoader()`  [INFERRED]
  docs/superpowers/plans/2026-12-16-loading-ui-redesign.md → components/shell/post-login-loader.tsx
- `Global Constraints` --references--> `generateNvidiaText()`  [INFERRED]
  docs/superpowers/plans/2026-12-16-track-create-modes-and-background-ui.md → lib/nvidia.ts
- `Task 1: Shared spinner + top progress bar primitives` --references--> `LoadingBar()`  [INFERRED]
  docs/superpowers/plans/2026-12-16-loading-ui-redesign.md → components/shared/loading-bar.tsx

## Import Cycles
- None detected.

## Communities (55 total, 4 thin omitted)

### Community 0 - "applications-view.tsx"
Cohesion: 0.11
Nodes (30): ApplicationsView(), DetailGrid(), EmptyState(), HackathonForm, JobForm, NotesSection(), SortableHeader(), SortKey (+22 more)

### Community 1 - "TasksView"
Cohesion: 0.14
Nodes (21): ApplicationsPage(), dynamic, maxDuration, dynamic, maxDuration, TasksPage(), dynamic, maxDuration (+13 more)

### Community 2 - "hackathon-form.tsx"
Cohesion: 0.06
Nodes (69): LoginContent(), LoginPage(), ExtensibleSelect(), DateField(), FormData, HackathonForm(), optionalNumber, schema (+61 more)

### Community 3 - "calendar-timeline.tsx"
Cohesion: 0.18
Nodes (22): CalendarDay, CalendarView(), EMPTY_EVENTS, EventRow(), formatCalendarDate(), WEEKDAYS, CalendarTimeline(), DayTimeline() (+14 more)

### Community 4 - "attention-strip.tsx"
Cohesion: 0.15
Nodes (16): ApplicationsPanel(), HubApplication, AttentionCard(), AttentionDateRole, AttentionGroup, AttentionItem, AttentionLane(), AttentionStrip() (+8 more)

### Community 5 - "tracks.ts"
Cohesion: 0.08
Nodes (34): StepSheet(), ActionResult, consumedQuotaSchema, createTrackItem(), createTrackPhase(), deleteTrackItem(), deleteTrackPhase(), editableDateSchema (+26 more)

### Community 6 - "attention-strip-render.cjs"
Cohesion: 0.10
Nodes (33): assert, assertSelectedGroup(), buttons(), controlledElement(), groups, lane(), links(), mobileTab() (+25 more)

### Community 7 - "PageTransition"
Cohesion: 0.10
Nodes (29): ApplicationsLoading(), CalendarLoading(), HubLoading(), NotesLoading(), TasksLoading(), TrackDetailLoading(), TracksLoading(), Skeleton() (+21 more)

### Community 9 - "preview-learning-plan-request.cjs"
Cohesion: 0.08
Nodes (21): { buildEnrichMessages }, { buildNvidiaRequestBody }, { buildOutlineMessages }, compact, compactMessages, enrich, enrichMessages, formInput (+13 more)

### Community 10 - "state-replay.cjs"
Cohesion: 0.09
Nodes (16): assert, fs, jsxRuntime, loadWithState(), Module, path, propsText(), React (+8 more)

### Community 11 - "ref_node_assert"
Cohesion: 0.11
Nodes (16): assert, { buildCalendarEvents, groupByDate, sourceLabel }, emptyInput, loadTs, { test }, assert, { DataAccessError, requireQueryData }, loadTs (+8 more)

### Community 12 - "browser.cjs"
Cohesion: 0.12
Nodes (18): assert, baselineArg, bundle(), checksOnly, connect(), fs, http, loadConfig (+10 more)

### Community 13 - "dependencies"
Cohesion: 0.09
Nodes (23): dependencies, class-variance-authority@^0.7.1, clsx@^2.1.1, framer-motion@^13.2.0, @hookform/resolvers@^3.10.0, lucide-react@^1.41.0, next@16.5.2, @radix-ui/react-label@^2.1.15 (+15 more)

### Community 14 - "nvidia.ts"
Cohesion: 0.18
Nodes (15): abortableSleep(), buildNvidiaRequestBody(), configuredEffort(), configuredThinking(), generateNvidiaText(), isJsonModeRejection(), isTemplateRejection(), NvidiaRequestError (+7 more)

### Community 15 - "countdown-pill.test.cjs"
Cohesion: 0.12
Nodes (15): assert, { CountdownPill, countdownShowsDate }, fs, makeItem(), Module, path, React, renderRow() (+7 more)

### Community 16 - "compilerOptions"
Cohesion: 0.11
Nodes (18): compilerOptions, allowJs, esModuleInterop, incremental, isolatedModules, jsx, lib, module (+10 more)

### Community 17 - "contract.ts"
Cohesion: 0.11
Nodes (32): Task 1: Convert contract (`lib/tracks/convert.ts` + limits), Server contract, GenerateLearningPlanResult, importTrack(), isValidDateOnly(), dateOnlySchema, extractJsonObject(), generatedDatesAreInRange() (+24 more)

### Community 18 - "package.json"
Cohesion: 0.12
Nodes (20): config, devDependencies, eslint@^9.39.5, eslint-config-next@^16.4.3, postcss@^8, tailwindcss@^3.4.1, @types/node@^20, @types/react@^19.3.0 (+12 more)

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
Nodes (17): Global Constraints, Review Focus, Task 2: Server action `convertPastedTrack`, Task 3: Modal mode picker + paste form, Task 4: Loader + background popup polish (desktop and mobile), Track Create Modes + Background UX Implementation Plan, Verification, consumeLearningPlanQuota() (+9 more)

### Community 25 - "username/route.ts"
Cohesion: 0.43
Nodes (4): GET(), PATCH(), usernameSchema, readProfile()

### Community 26 - "components.json"
Cohesion: 0.15
Nodes (12): aliases, components, utils, rsc, $schema, style, tailwind, baseColor (+4 more)

### Community 27 - "fixture.jsx"
Cohesion: 0.18
Nodes (11): LoadingBar(), NavLoader(), startListeners, date, eventsByDate, items, jobs, notes (+3 more)

### Community 28 - "ref_node_fs"
Cohesion: 0.17
Nodes (8): fs, assert, fs, migrations, path, root, schema, { test }

### Community 29 - "learning-plan-contract.test.cjs"
Cohesion: 0.14
Nodes (11): assert, { buildConvertMessages, convertPlanInputSchema, parseConvertedTrack }, { buildEnrichMessages, mergeEnrichment, parseEnrichment, planEnrichmentBatches, ENRICHMENT_BATCH_STEPS }, { buildOutlineMessages, parseOutline }, enrichmentContext, input, { LEARNING_PLAN_LIMITS }, { learningPlanInputSchema, parseGeneratedTrack } (+3 more)

### Community 30 - "nvidia.test.cjs"
Cohesion: 0.12
Nodes (14): typescript@^5, typescript, assert, fs, loadNvidia(), Module, { NvidiaRequestError, generateNvidiaText, buildNvidiaRequestBody }, path (+6 more)

### Community 31 - "layout.tsx"
Cohesion: 0.13
Nodes (16): metadata, raleway, RootLayout(), viewport, NameEntryGate(), ServiceWorkerRegister(), getServerSnapshot(), getSnapshot() (+8 more)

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
Cohesion: 0.29
Nodes (7): scripts, build, dev, lint, preview:plan, start, test

### Community 35 - "track-detail-view.tsx"
Cohesion: 0.08
Nodes (61): HubTrackRow, TracksPanel(), CountdownPill(), countdownShowsDate(), beginNav(), AddStepRow(), DateRange(), PhaseAccordion() (+53 more)

### Community 36 - "next.config.mjs"
Cohesion: 0.33
Nodes (4): connectSrc, csp, nextConfig, scriptSrc

### Community 37 - "tailwindcss"
Cohesion: 0.40
Nodes (4): tailwindcss-animate@^1.0.7, tailwindcss, tailwindcss-animate, config

### Community 38 - "Attention strip regressions"
Cohesion: 0.40
Nodes (4): Attention strip regressions, Desktop selector contract, Local browser verification, Verification boundaries

### Community 39 - "next"
Cohesion: 0.15
Nodes (12): HubTrackStep, TracksHero(), Spinner(), ConfirmDialog(), fieldLabelClass, inputClass, PhaseSheet(), haptics (+4 more)

### Community 43 - "framer-motion"
Cohesion: 0.18
Nodes (21): HubCard, icons, iconStyles, NavCards(), TasksPanel(), toastId(), NoteGridProps, MotionPreferences (+13 more)

### Community 44 - "notes-view.tsx"
Cohesion: 0.18
Nodes (16): dynamic, maxDuration, NotesPage(), NotesCarousel(), previewLines(), SegmentedTabs(), ColorDot(), NOTE_COLORS (+8 more)

### Community 45 - "import-track-modal.tsx"
Cohesion: 0.18
Nodes (15): actionMessage(), AI_STEPS, CreateMode, FieldErrors, formatResetDate(), ImportTrackModal(), InlineError(), LearningPlanQuotaResult (+7 more)

### Community 46 - "Track create modes + background UX — design"
Cohesion: 0.20
Nodes (9): Intent, Mobile, Non-goals, Part 1 — Mode choice and paste conversion, Part 2 — Continue-in-background control + popup, Part 2b — Loader (`components/tracks/plan-generation-loader.tsx`), Part 2c — Popup (`components/tracks/learning-plan-background.tsx`), Track create modes + background UX — design (+1 more)

### Community 47 - "cn"
Cohesion: 0.20
Nodes (17): FormSheet(), SheetHeader(), ModalShell(), spring, PRIORITY_TONES, MenuItem(), FormData, ProfileRenameModal() (+9 more)

### Community 48 - "enrich.ts"
Cohesion: 0.14
Nodes (16): enrichOutline(), mapWithLimit(), oneLine(), resourceUrlSchema, buildEnrichMessages(), EnrichedStep, enrichedStepSchema, ENRICHMENT_BATCH_STEPS (+8 more)

### Community 49 - "app/page.tsx"
Cohesion: 0.18
Nodes (14): bySoonest(), dynamic, GREETINGS, HubPage(), maxDuration, formatToday(), HubHeader(), QUICK_ACTIONS (+6 more)

### Community 50 - "createClient"
Cohesion: 0.25
Nodes (10): GET(), AuthResult, logInWithGoogle(), logOut(), ActionResult, noteIdSchema, noteSchema, getSiteUrl() (+2 more)

### Community 51 - "learning-plan-background.tsx"
Cohesion: 0.25
Nodes (10): BackgroundPlanContext, BackgroundPlanContextValue, BackgroundPlanJob, BackgroundPlanPopup(), BackgroundPlanStart, createJobId(), LearningPlanBackgroundProvider(), sameInput() (+2 more)

### Community 52 - "auth-background.tsx"
Cohesion: 0.33
Nodes (6): AuthBackground(), AuthCard(), ContourContext, paintAuthContours(), rings, createFrameScheduler()

### Community 53 - "calendar/page.tsx"
Cohesion: 0.38
Nodes (6): CalendarPage(), dynamic, maxDuration, buildCalendarEvents(), collect(), groupByDate()

### Community 54 - "Loading UI redesign"
Cohesion: 0.33
Nodes (5): Constraints, Decisions, Files, Intent, Loading UI redesign

## Knowledge Gaps
- **4 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `react` connect `cn` to `applications-view.tsx`, `hackathon-form.tsx`, `calendar-timeline.tsx`, `attention-strip.tsx`, `attention-strip-render.cjs`, `stubs.jsx`, `state-replay.cjs`, `dependencies`, `countdown-pill.test.cjs`, `package.json`, `select-theme.test.cjs`, `track-card.test.cjs`, `fixture.jsx`, `layout.tsx`, `track-detail-view.tsx`, `next`, `framer-motion`, `notes-view.tsx`, `import-track-modal.tsx`, `learning-plan-background.tsx`, `auth-background.tsx`?**
  _High betweenness centrality (0.279) - this node is a cross-community bridge._
- **Should `applications-view.tsx` be split into smaller, more focused modules?**
  _Cohesion score 0.10873440285204991 - nodes in this community are weakly interconnected._
- **Why does `next` connect `next` to `applications-view.tsx`, `TasksView`, `hackathon-form.tsx`, `calendar-timeline.tsx`, `attention-strip.tsx`, `tracks.ts`, `PageTransition`, `browser.cjs`, `dependencies`, `package.json`, `username/route.ts`, `fixture.jsx`, `layout.tsx`, `proxy.ts`, `track-detail-view.tsx`, `framer-motion`, `notes-view.tsx`, `import-track-modal.tsx`, `cn`, `app/page.tsx`, `createClient`, `learning-plan-background.tsx`, `auth-background.tsx`, `calendar/page.tsx`?**
  _High betweenness centrality (0.141) - this node is a cross-community bridge._
- **Should `TasksView` be split into smaller, more focused modules?**
  _Cohesion score 0.14245014245014245 - nodes in this community are weakly interconnected._
- **Why does `typescript` connect `nvidia.test.cjs` to `attention-strip-render.cjs`, `preview-learning-plan-request.cjs`, `state-replay.cjs`, `ref_node_assert`, `countdown-pill.test.cjs`, `package.json`, `ref_node_test`, `select-theme.test.cjs`, `smoke-plan-repeat.cjs`, `track-card.test.cjs`?**
  _High betweenness centrality (0.051) - this node is a cross-community bridge._
- **Should `hackathon-form.tsx` be split into smaller, more focused modules?**
  _Cohesion score 0.056179775280898875 - nodes in this community are weakly interconnected._
- **Should `tracks.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.08403361344537816 - nodes in this community are weakly interconnected._