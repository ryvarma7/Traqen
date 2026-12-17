/**
 * Session splash intro. Plays the animated SVG once, full-screen, over the app
 * while the app itself loads and renders underneath, then fades out.
 *
 * - Phones (`< md`) play `mobile-intro.svg` contained in the viewport.
 * - Portrait tablets (`>= md` and portrait) play `tablet-intro.svg`, authored
 *   for a portrait frame so the artwork stays sharp and uncropped.
 * - Landscape tablets and laptops play `laptop-intro.svg`, cover-fitted.
 * - Shown once per browser session (sessionStorage), skipped under reduced
 *   motion.
 *
 * The overlay is server-rendered and the visibility decision runs in a tiny
 * inline script placed before the app markup, so the intro is on screen at
 * first paint. A client-only effect would let the dashboard paint first and
 * then get covered when hydration lands.
 */
const SPLASH_SCRIPT = `(function(){
  try {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    if (window.sessionStorage.getItem("traqen:intro-seen") === "1") return;
    window.sessionStorage.setItem("traqen:intro-seen", "1");
  } catch (e) {}
  var root = document.documentElement;
  var el = document.getElementById("traqen-splash");
  var img = document.getElementById("traqen-splash-img");
  if (!el || !img) return;
  var tablet = window.matchMedia("(min-width: 768px)").matches;
  var portrait = window.matchMedia("(orientation: portrait)").matches;
  var variant = !tablet ? "mobile" : portrait ? "tablet" : "laptop";
  img.src = variant === "tablet" ? "/tablet-intro.svg" : variant === "laptop" ? "/laptop-intro.svg" : "/mobile-intro.svg";
  img.className = variant === "laptop" ? "h-full w-full object-cover" : "h-dvh w-full object-contain";
  root.classList.add("traqen-intro");
  root.style.overflow = "hidden";
  window.setTimeout(function(){
    el.classList.add("splash-intro-out");
    window.setTimeout(function(){
      root.classList.remove("traqen-intro");
      el.classList.remove("splash-intro-out");
      root.style.overflow = "";
    }, 250);
  }, 6000);
})();`;

export function SplashIntro() {
  return (
    <>
      <div
        id="traqen-splash"
        className="splash-intro fixed inset-0 z-[200] flex items-center justify-center overflow-hidden bg-black"
        role="presentation"
        aria-hidden
      >
        {/* The SVG owns its own keyframe timeline; native <img> keeps it out of the JS bundle. */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img id="traqen-splash-img" alt="" draggable={false} suppressHydrationWarning />
      </div>
      <script dangerouslySetInnerHTML={{ __html: SPLASH_SCRIPT }} />
    </>
  );
}
