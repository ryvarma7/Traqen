export const FLOW_LAYERS = 18;
export const FLOW_SEGMENTS = 120;
const POINTS = FLOW_SEGMENTS + 1;

export type FlowPalette = { fg: string; accent: string };
export const DEFAULT_FLOW_PALETTE: FlowPalette = {
  fg: "237,237,237",
  accent: "212,242,74",
};

/** Normalise a CSS hex token into an "r,g,b" triple, or keep the fallback. */
export function parseHexRgb(value: string, fallback: string): string {
  const match = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(value.trim());
  if (!match) return fallback;
  let hex = match[1];
  if (hex.length === 3) hex = hex.split("").map((channel) => channel + channel).join("");
  const n = parseInt(hex, 16);
  return `${(n >> 16) & 255},${(n >> 8) & 255},${n & 255}`;
}

type PointTrig = [number, number, number, number, number, number, number, number, number];

// Angular terms that never depend on time are cached once. The four time
// phases are expanded with sin(a + b) identities, so a frame needs ten
// shared trig calls instead of four for every point of every layer.
const points: PointTrig[] = [];
for (let i = 0; i < POINTS; i++) {
  const u = i / FLOW_SEGMENTS;
  points.push([
    Math.sin(u * 5.2), Math.cos(u * 5.2),
    Math.sin(u * 2.1), Math.cos(u * 2.1),
    Math.sin(u * 11.5), Math.cos(u * 11.5),
    Math.sin(u * 2.2), Math.cos(u * 2.2),
    (u - 0.5) * 1.16,
  ]);
}

const layers = Array.from({ length: FLOW_LAYERS }, (_, k) => ({
  band: k / (FLOW_LAYERS - 1) - 0.5,
  near: Math.exp(-Math.pow((k - FLOW_LAYERS * 0.5) / (FLOW_LAYERS * 0.32), 2)),
  lime: k === 8 || k === 9,
  sinB1: Math.sin(k * 0.34), cosB1: Math.cos(k * 0.34),
  sinB2: Math.sin(k * 0.2), cosB2: Math.cos(k * 0.2),
  sinB3: Math.sin(k * 0.6), cosB3: Math.cos(k * 0.6),
  sinB4: Math.sin(k * 0.45), cosB4: Math.cos(k * 0.45),
  sinShimmer: Math.sin(k * 0.5), cosShimmer: Math.cos(k * 0.5),
  sinK: Math.sin(k), cosK: Math.cos(k),
}));

type FlowContext = Pick<CanvasRenderingContext2D,
  "clearRect" | "beginPath" | "moveTo" | "lineTo" | "stroke" | "fillRect"
  | "strokeStyle" | "fillStyle" | "lineWidth" | "createRadialGradient">;

/** Obsidian flow: hairline contours drifting like ink in black water.
 *  Pure function of size and time. Spread and amplitude adapt to the
 *  viewport so portrait, landscape and ultrawide all fill the frame. */
export function paintAuthFlow(
  ctx: FlowContext,
  w: number,
  h: number,
  time: number,
  pointerX = 0,
  pointerY = 0,
  palette: FlowPalette = DEFAULT_FLOW_PALETTE
) {
  const s = time / 1000;
  const sinW1 = Math.sin(s * 0.35), cosW1 = Math.cos(s * 0.35);
  const sinW2 = Math.sin(s * 0.1), cosW2 = Math.cos(s * 0.1);
  const sinW3 = Math.sin(s * -0.22), cosW3 = Math.cos(s * -0.22);
  const sinW4 = Math.sin(s * -0.15), cosW4 = Math.cos(s * -0.15);
  const sinLime = Math.sin(s * 0.6), cosLime = Math.cos(s * 0.6);
  const cx = w * 0.5;
  const cy = h * 0.5;
  const spread = Math.min(h * 0.88, w * 1.7);
  const amp = Math.min(Math.min(w, h) * 0.13, spread * 0.16);

  ctx.clearRect(0, 0, w, h);
  ctx.lineWidth = 1;

  for (const layer of layers) {
    const sinP1 = layer.sinB1 * cosW1 + layer.cosB1 * sinW1;
    const cosP1 = layer.cosB1 * cosW1 - layer.sinB1 * sinW1;
    const sinP2 = layer.sinB2 * cosW2 + layer.cosB2 * sinW2;
    const cosP2 = layer.cosB2 * cosW2 - layer.sinB2 * sinW2;
    const sinP3 = layer.sinB3 * cosW3 + layer.cosB3 * sinW3;
    const cosP3 = layer.cosB3 * cosW3 - layer.sinB3 * sinW3;
    const sinP4 = layer.sinB4 * cosW4 + layer.cosB4 * sinW4;
    const cosP4 = layer.cosB4 * cosW4 - layer.sinB4 * sinW4;

    if (layer.lime) {
      const limeWave = sinLime * layer.cosK + cosLime * layer.sinK;
      const alpha = 0.05 + 0.14 * (0.5 + 0.5 * limeWave);
      ctx.strokeStyle = `rgba(${palette.accent},${alpha})`;
    } else {
      const shimmer = 0.5 + 0.5 * (sinW1 * layer.cosShimmer + cosW1 * layer.sinShimmer);
      const alpha = 0.035 + 0.075 * layer.near * (0.5 + 0.5 * shimmer);
      ctx.strokeStyle = `rgba(${palette.fg},${alpha})`;
    }

    ctx.beginPath();
    for (let i = 0; i < POINTS; i++) {
      const p = points[i];
      const wave1 = p[0] * cosP1 + p[1] * sinP1;
      const wave2 = p[2] * cosP2 + p[3] * sinP2;
      const wave3 = p[4] * cosP3 + p[5] * sinP3;
      const wave4 = p[6] * cosP4 + p[7] * sinP4;
      const y0 = layer.band * spread
        + wave1 * amp * (0.55 + 0.45 * wave2)
        + wave3 * amp * 0.22
        + wave4 * amp * 0.35;
      const x0 = p[8] * w;
      const x = cx + x0 + pointerX * (y0 + spread * 0.23) * 0.12;
      const y = cy + y0 + pointerY * x0 * 0.12;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();
  }

  const glow = ctx.createRadialGradient(cx, cy, 0, cx, cy, Math.min(w, h) * 0.55);
  glow.addColorStop(0, `rgba(${palette.accent},0.05)`);
  glow.addColorStop(1, "rgba(0,0,0,0)");
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, w, h);
}
