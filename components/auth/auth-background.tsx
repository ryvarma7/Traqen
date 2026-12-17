"use client";

import * as React from "react";
import { DEFAULT_FLOW_PALETTE, paintAuthFlow, parseHexRgb } from "@/lib/auth-flow";
import { createFrameScheduler } from "@/lib/frame-scheduler";

/* ─── Obsidian flow ───────────────────────────────────────────────────────
    Eighteen hairline contours drift across the screen like ink in black
    water; the inner lines catch a gentle lime shimmer. Motion is time-based,
    so resizes morph smoothly instead of jumping, and every viewport
    (portrait, landscape, ultrawide) fills the frame from the same math.
    Pointer movement eases a subtle parallax. One canvas, one rAF loop, DPR
    capped at 2, paused on hidden tabs, static frame under reduced motion. */

const STATIC_TIME = 4200;
const RESIZE_EASE_MS = 160;
const POINTER_EASE_MS = 220;

export function AuthBackground() {
  const canvasRef = React.useRef<HTMLCanvasElement>(null);

  React.useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const preference = window.matchMedia("(prefers-reduced-motion: reduce)");
    let raf = 0;
    let dpr = 1;
    let width = 0;
    let height = 0;
    let viewW = 0;
    let viewH = 0;
    let elapsed = 0;
    let lastNow = 0;
    let pointerX = 0;
    let pointerY = 0;
    let targetPointerX = 0;
    let targetPointerY = 0;
    let palette = DEFAULT_FLOW_PALETTE;

    const readPalette = () => {
      const style = getComputedStyle(canvas);
      palette = {
        fg: parseHexRgb(style.getPropertyValue("--color-fg"), DEFAULT_FLOW_PALETTE.fg),
        accent: parseHexRgb(style.getPropertyValue("--color-accent"), DEFAULT_FLOW_PALETTE.accent),
      };
    };

    const paintStatic = () => {
      viewW = width;
      viewH = height;
      pointerX = targetPointerX = 0;
      pointerY = targetPointerY = 0;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      paintAuthFlow(ctx, width, height, STATIC_TIME, 0, 0, palette);
    };

    const fit = () => {
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      width = Math.max(1, window.innerWidth);
      height = Math.max(1, window.innerHeight);
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      if (viewW === 0 || viewH === 0 || preference.matches) {
        viewW = width;
        viewH = height;
      }
      readPalette();
      if (preference.matches) paintStatic();
      else {
        // Paint immediately so a resize never shows an empty frame and a
        // backgrounded tab still has content when it becomes visible.
        ctx.setTransform(dpr * (width / viewW), 0, 0, dpr * (height / viewH), 0, 0);
        paintAuthFlow(ctx, viewW, viewH, elapsed, pointerX, pointerY, palette);
      }
    };

    const loop = (now: number) => {
      const dt = lastNow ? Math.min(now - lastNow, 64) : 16;
      lastNow = now;
      elapsed += dt;

      // Ease toward the new layout so resizes glide instead of snapping.
      const resizeK = 1 - Math.exp(-dt / RESIZE_EASE_MS);
      viewW += (width - viewW) * resizeK;
      viewH += (height - viewH) * resizeK;
      if (Math.abs(width - viewW) < 0.05) viewW = width;
      if (Math.abs(height - viewH) < 0.05) viewH = height;

      const pointerK = 1 - Math.exp(-dt / POINTER_EASE_MS);
      pointerX += (targetPointerX - pointerX) * pointerK;
      pointerY += (targetPointerY - pointerY) * pointerK;

      // Paint in eased view coordinates and stretch them to the live canvas.
      ctx.setTransform(dpr * (width / viewW), 0, 0, dpr * (height / viewH), 0, 0);
      paintAuthFlow(ctx, viewW, viewH, elapsed, pointerX, pointerY, palette);
      raf = requestAnimationFrame(loop);
    };

    const onVisibility = () => {
      cancelAnimationFrame(raf);
      lastNow = 0;
      if (document.hidden) return;
      if (preference.matches) paintStatic();
      else raf = requestAnimationFrame(loop);
    };

    const onPointerMove = (event: PointerEvent) => {
      targetPointerX = (event.clientX / width - 0.5) * 2;
      targetPointerY = (event.clientY / height - 0.5) * 2;
    };

    fit();
    onVisibility();
    const resize = createFrameScheduler(fit);
    window.addEventListener("resize", resize.schedule, { passive: true });
    window.addEventListener("pointermove", onPointerMove, { passive: true });
    document.addEventListener("visibilitychange", onVisibility);
    preference.addEventListener("change", onVisibility);
    return () => {
      cancelAnimationFrame(raf);
      resize.cancel();
      window.removeEventListener("resize", resize.schedule);
      window.removeEventListener("pointermove", onPointerMove);
      document.removeEventListener("visibilitychange", onVisibility);
      preference.removeEventListener("change", onVisibility);
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden
      className="pointer-events-none absolute inset-0 h-full w-full"
    />
  );
}
