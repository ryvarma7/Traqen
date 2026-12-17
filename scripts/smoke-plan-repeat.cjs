/**
 * Live check of the learning-plan generation: mirrors the Tracks action.
 *
 *   node scripts/smoke-plan-repeat.cjs [runs]
 *
 * For each run it makes the outline attempt, and on a timeout or a contract
 * mismatch it makes the compact outline retry, exactly like
 * lib/actions/tracks.ts. It then enriches every phase, exactly like the
 * action does.
 *
 * This is the script to run when changing the prompt, the plan size or the
 * time budgets: it reports how big the plan came out, how long each stage
 * took, and how many phases failed to enrich.
 */
const fs = require("node:fs");
const path = require("node:path");
const Module = require("node:module");
const ts = require("typescript");

const root = path.resolve(__dirname, "..");
const runs = Number(process.argv[2] || 3);

for (const line of fs.readFileSync(path.join(root, ".env.local"), "utf8").split(/\r?\n/)) {
  const match = line.match(/^([A-Z0-9_]+)=(.*?)\r?$/);
  // A real environment variable wins over .env.local.
  if (match && process.env[match[1]] === undefined) {
    process.env[match[1]] = match[2];
  }
}

function loadTs(relative) {
  const filename = path.resolve(root, relative);
  const source = fs.readFileSync(filename, "utf8");
  const code = ts.transpileModule(source, {
    compilerOptions: {
      target: ts.ScriptTarget.ES2020,
      module: ts.ModuleKind.CommonJS,
      esModuleInterop: true,
    },
    fileName: filename,
  }).outputText;
  const mod = new Module(filename, module);
  mod.filename = filename;
  mod.paths = Module._nodeModulePaths(path.dirname(filename));
  const originalRequire = mod.require.bind(mod);
  mod.require = (request) => {
    if (request.startsWith("@/lib/")) {
      return loadTs(`lib/${request.slice("@/lib/".length)}.ts`);
    }
    return originalRequire(request);
  };
  mod._compile(code, filename);
  return mod.exports;
}

const { generateGeminiText } = loadTs("lib/gemini.ts");
const { learningPlanInputSchema, trackSchema } = loadTs("lib/tracks/contract.ts");
const { buildOutlineMessages, parseOutline } = loadTs("lib/tracks/outline.ts");
const {
  buildEnrichMessages,
  mergeEnrichment,
  parseEnrichment,
  planEnrichmentBatches,
  retryableBatches,
  ENRICHMENT_BATCH_STEPS,
} = loadTs("lib/tracks/enrich.ts");

// The same budgets the action uses.
const OUTLINE_TIMEOUT_MS = 160_000;
const COMPACT_OUTLINE_TIMEOUT_MS = 30_000;
const ENRICH_TIMEOUT_MS = 45_000;
const ENRICH_STAGGER_MS = 200;

const input = learningPlanInputSchema.parse({
  topic: "Machine learning for web developers",
  specs:
    "Two portfolio projects (one tabular classifier, one deployed model behind an API). Weekly checkpoints.",
  timeframe: "Twelve weeks",
  startDate: "2026-10-21",
  endDate: "2027-01-11",
});

console.log(
  `Plan size for a 12-week window: the model decides — the window and the topic set the shape.`
);
console.log("");

async function runOutline() {
  for (const compact of [false, true]) {
    const started = Date.now();
    try {
      const { system, user } = buildOutlineMessages(input, { compact });
      const raw = await generateGeminiText(user, {
        system,
        thinkingLevel: compact ? "MINIMAL" : undefined,
        timeoutMs: compact ? COMPACT_OUTLINE_TIMEOUT_MS : OUTLINE_TIMEOUT_MS,
      });
      const parsed = parseOutline(raw, input);
      const seconds = ((Date.now() - started) / 1000).toFixed(1);
      if (parsed.ok) {
        return { outline: parsed.outline, label: `outline ${compact ? "compact" : "full"}`, seconds };
      }
      console.log(`  outline (${compact ? "compact" : "full"}): INVALID ${parsed.error} — ${seconds}s`);
    } catch (error) {
      const seconds = ((Date.now() - started) / 1000).toFixed(1);
      console.log(`  outline (${compact ? "compact" : "full"}): ERROR ${error.code} — ${seconds}s`);
    }
  }
  return null;
}

async function runEnrichment(outline) {
  const batches = planEnrichmentBatches(outline, ENRICHMENT_BATCH_STEPS);
  const briefs = batches.map((batch) => ({
    phaseIndex: batch.phaseIndex,
    indexes: batch.steps.map((step) => step.index),
    brief: {
      title: outline.phases[batch.phaseIndex].title,
      description: outline.phases[batch.phaseIndex].description ?? null,
      stepCount: outline.phases[batch.phaseIndex].items.length,
      steps: batch.steps,
    },
  }));

  const writeBatch = async (entry, index) => {
    if (index > 0) {
      await new Promise((resolve) =>
        setTimeout(resolve, ENRICH_STAGGER_MS * (index % 8))
      );
    }
    try {
      const { system, user } = buildEnrichMessages({
        trackTitle: outline.track_title,
        trackDescription: outline.description ?? null,
        topic: input.topic,
        phase: entry.brief,
      });
      const raw = await generateGeminiText(user, {
        system,
        thinkingLevel: "MINIMAL",
        timeoutMs: ENRICH_TIMEOUT_MS,
      });
      const parsed = parseEnrichment(raw);
      if (!parsed.ok) return null;
      const allowed = new Set(entry.indexes);
      return new Map([...parsed.steps].filter(([stepIndex]) => allowed.has(stepIndex)));
    } catch {
      return null;
    }
  };

  const started = Date.now();
  const results = await Promise.all(briefs.map((entry, index) => writeBatch(entry, index)));

  const retry = retryableBatches(batches, results);
  if (retry.length > 0) {
    const retryIndexes = retry.map((batch) => batches.indexOf(batch));
    const retryResults = await Promise.all(
      retry.map((batch, index) => writeBatch(briefs[retryIndexes[index]], index))
    );
    retryIndexes.forEach((originalIndex, index) => {
      results[originalIndex] = retryResults[index];
    });
  }

  const perPhase = outline.phases.map(() => new Map());
  briefs.forEach((entry, index) => {
    const value = results[index];
    if (!value) return;
    for (const [stepIndex, step] of value) perPhase[entry.phaseIndex].set(stepIndex, step);
  });

  const seconds = ((Date.now() - started) / 1000).toFixed(1);
  const { track, failedPhases } = mergeEnrichment(
    outline,
    perPhase.map((steps) => (steps.size > 0 ? steps : null))
  );
  return { track, failedPhases, seconds, batches: briefs.length, retried: retry.length };
}

(async () => {
  let ok = 0;
  for (let index = 0; index < runs; index += 1) {
    const started = Date.now();
    let outcome = "FAILED";

    const outlined = await runOutline();
    if (outlined) {
      const enriched = await runEnrichment(outlined.outline);
      const validated = trackSchema.safeParse(enriched.track);
      if (validated.success) {
        const steps = validated.data.phases.reduce(
          (total, phase) => total + phase.items.length,
          0
        );
        outcome = `OK — ${validated.data.phases.length} phases, ${steps} steps, ${enriched.failedPhases} phases failed to enrich (${enriched.batches} batches, ${enriched.retried} retried)`;
        ok += 1;
      } else {
        outcome = `INVALID final validation (${validated.error.issues.length} issues)`;
      }
      console.log(
        `  ${outlined.label} in ${outlined.seconds}s, enrichment in ${enriched.seconds}s`
      );
    }

    console.log(
      `run ${index + 1}: ${outcome} — total ${((Date.now() - started) / 1000).toFixed(1)}s`
    );
  }
  console.log(`\n${ok}/${runs} produced a valid plan`);
})();
