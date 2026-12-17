const assert = require("node:assert/strict");
const { test } = require("node:test");
const loadTs = require("./performance/load-ts.cjs");
const { createFrameScheduler } = loadTs("lib/frame-scheduler.ts");
const { blurIn, itemVariants, listVariants, listItemTransition } = loadTs("lib/motion.ts");

test("a burst of scroll/resize events performs at most one read per frame", () => {
  let next = 0, reads = 0;
  const pending = new Map();
  const scheduler = createFrameScheduler(() => reads++, (cb) => { pending.set(++next, cb); return next; }, (id) => pending.delete(id));
  for (let i = 0; i < 200; i++) scheduler.schedule();
  assert.equal(pending.size, 1);
  const flush = () => { const callbacks = [...pending.values()]; pending.clear(); callbacks.forEach((callback) => callback(16)); };
  flush();
  assert.equal(reads, 1);
  scheduler.schedule();
  flush();
  assert.equal(reads, 2);
  scheduler.schedule();
  scheduler.cancel();
  flush();
  assert.equal(reads, 2, "Unmount cleanup cancels the pending layout read");
  scheduler.schedule();
  flush();
  assert.equal(reads, 3, "Scheduling still works after cancellation");
});

test("list entrances are capped at 500ms including their last item's animation", () => {
  assert.equal(listVariants.visible.transition, undefined);
  for (const index of [0, 1, 5, 119, 9999]) {
    const transition = listItemTransition(index);
    assert.ok(transition.delay + transition.duration <= 0.5);
    assert.equal(transition.layout.delay, undefined, "Reorders do not inherit entrance delays");
    assert.equal(itemVariants.visible(index).filter, "none");
  }
  assert.equal(listItemTransition(1).delay, 0.05);
  assert.equal(listItemTransition(-1).delay, 0);
  assert.equal(blurIn.animate.filter, "none", "Settled surfaces release their blur layers");
});

function recordingContext() {
  const commands = [];
  return { commands, globalAlpha: 1, strokeStyle: "", fillStyle: "", lineWidth: 1,
    clearRect(...args) { commands.push(["clear", ...args]); },
    beginPath() { commands.push(["begin"]); },
    moveTo(...args) { commands.push(["move", ...args]); },
    lineTo(...args) { commands.push(["line", ...args]); },
    stroke() { commands.push(["stroke", this.strokeStyle]); },
    fillRect(...args) { commands.push(["fillRect", ...args, this.fillStyle]); },
    createRadialGradient() { return { addColorStop() {} }; },
  };
}

test("flow geometry is finite across portrait, landscape and ultrawide", () => {
  const { paintAuthFlow, FLOW_LAYERS, FLOW_SEGMENTS } = loadTs("lib/auth-flow.ts");
  for (const [w, h] of [[360, 800], [390, 844], [820, 1180], [768, 1024], [1280, 720], [1440, 900], [3440, 1440], [2560, 1440]]) {
    for (const time of [0, 1200, 4200, 16000, 600000]) {
      const ctx = recordingContext();
      paintAuthFlow(ctx, w, h, time);
      const strokes = ctx.commands.filter((c) => c[0] === "stroke");
      assert.equal(strokes.length, FLOW_LAYERS, `layers at ${w}x${h}`);
      assert.equal(ctx.commands.filter((c) => c[0] === "move").length, FLOW_LAYERS);
      assert.equal(ctx.commands.filter((c) => c[0] === "line").length, FLOW_LAYERS * FLOW_SEGMENTS);
      for (const c of ctx.commands) {
        for (const v of c.slice(1)) {
          if (typeof v === "number") assert.ok(Number.isFinite(v), `finite vertex at ${w}x${h}`);
        }
      }
      // Layers must actually spread vertically at every aspect ratio.
      const ys = ctx.commands.filter((c) => c[0] === "move" || c[0] === "line").map((c) => c[2]);
      const span = Math.max(...ys) - Math.min(...ys);
      assert.ok(span > Math.min(w, h) * 0.35, `flow covers ${w}x${h}: span ${span.toFixed(1)}`);
      assert.ok(span < Math.max(w, h) * 1.6, `flow stays bounded at ${w}x${h}: span ${span.toFixed(1)}`);
    }
  }
});

test("flow is deterministic for a given time and size", () => {
  const { paintAuthFlow } = loadTs("lib/auth-flow.ts");
  for (const [w, h] of [[390, 844], [1440, 900]]) {
    for (const time of [0, 4200, 60000]) {
      const a = recordingContext(), b = recordingContext();
      paintAuthFlow(a, w, h, time, 0.3, -0.4);
      paintAuthFlow(b, w, h, time, 0.3, -0.4);
      assert.equal(JSON.stringify(a.commands), JSON.stringify(b.commands));
    }
  }
});

test("flow advances smoothly frame to frame with no jumps", () => {
  const { paintAuthFlow } = loadTs("lib/auth-flow.ts");
  let prev = null;
  let maxStep = 0;
  for (let frame = 0; frame < 600; frame++) {
    const ctx = recordingContext();
    paintAuthFlow(ctx, 1440, 900, frame * 16.667);
    const ys = ctx.commands.filter((c) => c[0] === "move" || c[0] === "line").map((c) => c[2]);
    if (prev) for (let i = 0; i < ys.length; i++) maxStep = Math.max(maxStep, Math.abs(ys[i] - prev[i]));
    prev = ys;
  }
  assert.ok(maxStep < 6, `largest per-frame move is smooth: ${maxStep.toFixed(2)}px`);
});

test("flow frames use 10 trig calls rather than 4,000+", () => {
  let calls = 0;
  const math = Object.create(Math);
  math.sin = (x) => { calls++; return Math.sin(x); };
  math.cos = (x) => { calls++; return Math.cos(x); };
  const { paintAuthFlow } = loadTs("lib/auth-flow.ts", { Math: math });
  calls = 0; // Exclude the one-time point cache initialization.
  paintAuthFlow(recordingContext(), 1440, 900, 1200);
  assert.equal(calls, 10);
});

test("flow palette parser accepts tokens and rejects junk", () => {
  const { parseHexRgb } = loadTs("lib/auth-flow.ts");
  assert.equal(parseHexRgb("#EDEDED", "1,1,1"), "237,237,237");
  assert.equal(parseHexRgb(" #d4f24a ", "1,1,1"), "212,242,74");
  assert.equal(parseHexRgb("#fff", "1,1,1"), "255,255,255");
  assert.equal(parseHexRgb("not-a-color", "1,1,1"), "1,1,1");
  assert.equal(parseHexRgb("", "1,1,1"), "1,1,1");
});
