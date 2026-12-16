# Mobile layout optimization — design

Date: 2026-12-16
Status: approved approach (per-shell + per-screen mobile-first pass + viewport tests)

## Intent

Make every Traqen screen feel deliberate on phones (320–430px), tablets
(600–1023px) and desktop. Traqen is used as a mobile web app (PWA), so touch
ergonomics, safe areas, readable inputs and smooth motion matter more than
dense desktop parity.

## Goals

- Phone: single column, thumb-reachable primary actions, 44px minimum touch
  targets, no horizontal page overflow at 320px, 16px inputs (no iOS zoom).
- Tablet: icon rail navigation (tablet tier between phone tab bar and desktop
  sidebar), two-column card grids, centred form widths.
- Motion: active tab indicator morphs with shared layout, blur-in/list layout
  preserved, reduced-motion respected.
- Verified with automated viewport checks at 320, 360, 375, 390, 414, 768,
  820 and 1024px across all views.

## Non-goals

- No IA change (nav destinations stay the same).
- No visual redesign of the black/white design system.
- No desktop layout rework beyond shared fixes.

## Research basis

- Material 3 breakpoints: compact <600dp (bottom nav), medium 600–839dp
  (horizontal nav / rail), expanded 840dp+ (rail/sidebar).
- Material 3 nav bar: 3–5 destinations, labels always visible, active
  indicator, re-tap scrolls to top, FAB above/within bar not covering it.
- Apple HIG / M3 touch targets: 44×44px minimum, 48dp preferred, 8px gaps.
- Vercel Web Interface Guidelines: inputs ≥16px on mobile; verify multiple
  viewports.
- Linear/Vercel/Notion mobile: single-column cards on phone, 2-column on
  tablet, tables convert to cards below md, sheets for forms on phone.

## Approaches considered

1. Shell + responsive audit only — low risk, leaves per-screen reflow issues.
2. Per-screen mobile-first pass + tablet tier + motion polish — recommended,
   touches all views.
3. Incremental section-by-section — slowest, same end state.

Chosen: 2.

## Changes

### Shell (`components/shell/*`)
- Third tier: phone (<768px) = top bar + floating tab bar; tablet (768–1023px)
  = compact icon rail; desktop (≥1024px) = full sidebar. `AppSidebar` shows
  labels only at `lg`; icon rail rows stay 44px targets with title/aria-label.
- `MobileTabBar`: active pill uses shared layout animation (`layoutId`), labels
  stay visible on all widths including ≤360px, re-tapping the active tab
  scrolls to top (M3 behaviour), safe-area bottom preserved, `+` stays 44px.
- `PageTransition`: responsive gutters `px-4 sm:px-5 md:px-6 lg:px-8`,
  bottom padding clears the floating bar on phones only.
- `MobileTopBar`: safe area, 44px targets.

### Shared primitives
- `Input`, `Textarea`, `Select`, form fields: `text-base md:text-sm` to stop
  iOS Safari zoom.
- Coarse-pointer CSS: `.pill-btn`, `.nav-item`, small headers/links get
  44px minimum hit area. Small icon-only buttons (sort arrow, card delete,
  calendar chevrons, eye toggle, phase edit, etc.) get 44px hit boxes.
- `SegmentedTabs`: taller touch target on touch devices.
- `ModalShell`/`FormSheet`: bottom sheet on phone with drag-handle affordance,
  centred dialog on tablet+; body scroll lock preserved.

### Hub (`components/hub/*`, `app/(app)/page.tsx`)
- `HubHeader`: quick-action pills become a 2×2 grid on phones, inline row from
  sm up.
- `TasksPanel`, `ApplicationsPanel`, `TracksPanel`: 44px link/row targets on
  mobile; header "view all" links padded to touch size.
- `CalendarTimeline`: header chevron 44px, month/day cells already sized;
  timeline scroll container unchanged.
- `NotesCarousel`: privacy toggle 44px hit area; card width adapts at 320px
  (`w-[calc(100vw-3.5rem)] max-w-72`).
- `AttentionStrip`: group tabs already 44px; month arrows / small controls
  enlarged.

### Views
- `ApplicationsView`: mobile tabs min-height 44px, filter select full width,
  card stack unchanged.
- `TasksView`: sort row wraps/scrolls on narrow phones, sort buttons 44px;
  accordion rows already 44px.
- `NotesView`: color dots, close, bottom actions 44px; masonry 1/2/3 cols.
- `CalendarView`: month controls 44px; mobile selected-day panel.
- `TracksView`: filter/sort segmented controls scroll horizontally on narrow
  screens, 44px targets; delete button on card gets 44px hit box.
- `TrackDetailView`: back link and Catch-up buttons 44px; phase edit 44px;
  sticky bottom "Up next" action not added (keeps scroll simple).
- Tablet grids: 2 columns at `md`, 3 at `lg`/`xl` where present.

## Motion

- Shared-layout pill on the mobile tab bar.
- Blur-in for local expansion (unchanged).
- `whileTap` press feedback on all tappable rows/cards.
- `prefers-reduced-motion` kills all of the above (existing global rule).

## Testing

New script `tests/performance/mobile-viewports.cjs` (CDP, no new dependency)
builds the existing fixture bundle (extended with a full-shell view), then for
each viewport 320×568, 360×740, 375×812, 390×844, 414×896, 768×1024, 820×1180,
1024×768:
- asserts `documentElement.scrollWidth <= innerWidth` (no horizontal overflow)
- asserts all visible interactive elements have min 44px hit dimension (where
  applicable; inline text links exempt)
- asserts mobile tab bar visible <768, hidden ≥768; rail visible ≥768
- asserts no input computed font-size <16px below 768px.

Plus `npm run build`, `npm run lint`, `npm test`.
