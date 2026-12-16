# Loading UI redesign

## Intent

Replace the pill `LoadingBar` everywhere with production loading patterns:
shape-matched route skeletons, a thin top navigation progress bar, compact
inline spinners for pending actions, and calm delayed reveal so fast loads do
not flash.

## Decisions

- **Arrival (route change):** each route gets a `loading.tsx` skeleton matching
  the real layout, wrapped in `PageTransition`. `/tracks/[id]/loading.tsx`
  already exists and is kept/refined.
- **Navigation progress:** replace the blurred veil in `NavLoader` with a fix
  2px monochrome top bar. Delay ~120ms, minimum visible ~320ms, watchdog 10s,
  suppress same-URL clicks, reduced-motion expands to static full-width.
- **Actions (buttons/checkboxes/toggles):** replace `LoadingBar` with compact
  `Spinner` (monochrome border arc, reduced-motion static), keep `Saving…`
  labels and disabled states, preserve button width.
- **Dynamic imports:** form loading placeholders become skeleton blocks, not
  text.
- **Long-running:** `PlanGenerationLoader` and `PostLoginLoader` keep their
  context but use the shared primitives; post-login holds until first paint,
  no artificial delay.
- **Skeletons:** low-contrast monochrome blocks, pulse 1.6s, disabled under
  `prefers-reduced-motion`; parent has `aria-busy`, blocks `aria-hidden`.

## Constraints

- Black monochrome tokens only (`#0B0B0B`/`#111111`/`#141414`, hairline `#1A1A1A`).
- Blur-in remains the only page entrance motion; do not stack bar + blur + spinner.
- No UI layout shifts: skeleton heights match real content.

## Files

- `app/globals.css` — spinner keyframes, keep `.skeleton` and `.loading-bar`
  (repurposed as top bar).
- `components/shared/loading-bar.tsx` — thin top bar + `Spinner`.
- `components/shell/nav-loader.tsx` — remove veil/blur, render top bar.
- `app/**/loading.tsx` — add six route skeletons.
- Replace `LoadingBar` usages in components with `Spinner`.
- Dynamic import placeholders in `tasks-view.tsx`, `applications-view.tsx`.
