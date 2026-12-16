"use client";

import * as React from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowLeft,
  ArrowRight,
  CalendarDays,
  Check,
  ClipboardPaste,
  Sparkles,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { FormSheet } from "@/components/shared/form-sheet";
import { Spinner } from "@/components/shared/spinner";
import { PlanGenerationLoader } from "@/components/tracks/plan-generation-loader";
import { inputClass } from "@/components/tracks/fields";
import { useMotionPreferences } from "@/components/shared/motion-provider";
import { beginNav } from "@/components/shell/nav-loader";
import {
  convertPastedTrack,
  getLearningPlanQuota,
  importTrack,
} from "@/lib/actions/tracks";
import type { LearningPlanInput, ParsedTrack } from "@/lib/tracks/contract";
import { LEARNING_PLAN_LIMITS } from "@/lib/tracks/limits";
import { haptics } from "@/lib/haptics";
import { diffDaysISO, isValidDateOnly, todayISO } from "@/lib/dates";
import { blurIn, blurInTransition } from "@/lib/motion";
import { cn } from "@/lib/utils";
import { useLearningPlanBackground } from "@/components/tracks/learning-plan-background";

const DEFAULT_QUOTA_LIMIT = 5;

type CreateMode = "ai" | "paste" | null;
type StepKey = "mode" | "details" | "generating" | "review";

const AI_STEPS = ["Details", "Generate", "Review"] as const;
const PASTE_STEPS = ["Your plan", "Review"] as const;

type LearningPlanQuotaResult = {
  used?: number;
  remaining?: number;
  limit?: number;
  resetDate?: string | null;
  error?: string;
};

type QuotaState = {
  used: number;
  remaining: number;
  limit: number;
  resetDate: string | null;
};

type FieldErrors = {
  topic?: string;
  specs?: string;
  timeframe?: string;
  dates?: string;
  plan?: string;
  pasteTimeframe?: string;
  pasteDates?: string;
};

function shiftTrackDates(track: ParsedTrack, delta: number): ParsedTrack {
  if (delta === 0) return track;
  return {
    ...track,
    phases: track.phases.map((phase) => ({
      ...phase,
      items: phase.items.map((item) => {
        if (typeof item.offset_days === "number" && item.offset_days !== null) {
          return { ...item, offset_days: item.offset_days + delta };
        }
        if (item.absolute_date) {
          const shifted = new Date(`${item.absolute_date}T00:00:00`);
          shifted.setDate(shifted.getDate() + delta);
          const y = shifted.getFullYear();
          const m = String(shifted.getMonth() + 1).padStart(2, "0");
          const d = String(shifted.getDate()).padStart(2, "0");
          return { ...item, absolute_date: `${y}-${m}-${d}` };
        }
        return item;
      }),
    })),
  };
}

function formatResetDate(value?: string | null): string | null {
  if (!value) return null;
  const datePart = value.slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(datePart)) return null;

  const date = new Date(`${datePart}T12:00:00`);
  if (Number.isNaN(date.getTime())) return null;
  return date.toLocaleDateString(undefined, { month: "short", day: "numeric" });
}

function normaliseCode(code?: string): string {
  return code?.trim().toLowerCase().replace(/[-\s]+/g, "_") ?? "";
}

function actionMessage(
  code: string | undefined,
  fallback: string
): string {
  const normalised = normaliseCode(code);

  switch (normalised) {
    case "quota_exceeded":
      return "You’ve used today’s 5 AI plans. Try again after the quota resets.";
    case "quota_unavailable":
      return "We couldn’t check your AI plan quota right now. Please try again.";
    case "quota_setup_required":
      return "AI planning is temporarily unavailable. Please try again later.";
    case "invalid_input":
    case "validation":
      return "Check your topic and dates, then try again.";
    case "invalid_plan":
      return "The AI planner returned an incomplete plan. Please try again.";
    case "generation_not_configured":
      return "AI planning is temporarily unavailable. Please try again later.";
    case "generation_timeout":
      return "The AI planner took too long to respond. Please try again.";
    case "generation_incomplete":
      return "The AI planner response was cut off. Please try again.";
    case "generation_unavailable":
    case "provider":
    case "generation_failed":
      return "The AI planner is unavailable right now. Please try again in a moment.";
    case "unauthenticated":
    case "auth":
    case "sign_in":
      return "Your session has expired. Refresh the page and try again.";
    case "save":
    case "save_failed":
    case "database":
      return "We couldn’t save this learning track. Please try again.";
    default:
      break;
  }

  if (normalised.includes("quota") || normalised.includes("limit") || normalised.includes("rate")) {
    return "We couldn’t check your AI plan quota right now. Please try again.";
  }
  if (normalised.includes("validation") || normalised.includes("input")) {
    return "Check your topic and dates, then try again.";
  }
  if (normalised.includes("provider") || normalised.includes("generation")) {
    return "The AI planner is unavailable right now. Please try again in a moment.";
  }
  if (normalised.includes("auth") || normalised.includes("sign_in")) {
    return "Your session has expired. Refresh the page and try again.";
  }
  if (normalised.includes("save") || normalised.includes("database")) {
    return "We couldn’t save this learning track. Please try again.";
  }

  return fallback;
}

export function ImportTrackModal({  open,
  onClose,
  resumeReady = false,
}: {
  open: boolean;
  onClose: () => void;
  resumeReady?: boolean;
}) {
  const router = useRouter();
  const reduceMotion = useMotionPreferences();
  const { start, claimReady, continueInBackground, clear: clearBackgroundJob } = useLearningPlanBackground();
  const [mode, setMode] = React.useState<CreateMode>(null);
  const [step, setStep] = React.useState(0);
  const [track, setTrack] = React.useState<ParsedTrack | null>(null);
  const [topic, setTopic] = React.useState("");
  const [specs, setSpecs] = React.useState("");
  const [timeframe, setTimeframe] = React.useState("");
  const [startDate, setStartDate] = React.useState(() => todayISO());
  const [endDate, setEndDate] = React.useState("");
  const [pastePlan, setPastePlan] = React.useState("");
  const [pasteTimeframe, setPasteTimeframe] = React.useState("");
  const [pasteStartDate, setPasteStartDate] = React.useState(() => todayISO());
  const [pasteEndDate, setPasteEndDate] = React.useState("");
  const [fieldErrors, setFieldErrors] = React.useState<FieldErrors>({});
  const [pasteErrors, setPasteErrors] = React.useState<FieldErrors>({});
  const [errorMessage, setErrorMessage] = React.useState<string | null>(null);
  const [quota, setQuota] = React.useState<QuotaState | null>(null);
  const [quotaLoading, setQuotaLoading] = React.useState(false);
  const [quotaError, setQuotaError] = React.useState<string | null>(null);
  const [generating, setGenerating] = React.useState(false);
  const [saving, setSaving] = React.useState(false);
  const generationRequest = React.useRef(0);
  const startTouchedRef = React.useRef(false);

  React.useEffect(() => {
    if (!open || !resumeReady) return;
    const readyJob = claimReady();
    if (!readyJob?.track) return;

    setTopic(readyJob.input.topic);
    setSpecs(readyJob.input.specs);
    setTimeframe(readyJob.input.timeframe);
    startTouchedRef.current = true;
    setStartDate(readyJob.input.startDate);
    setEndDate(readyJob.input.endDate ?? "");
    setMode("ai");
    setTrack(readyJob.track);
    setStep(2);
    setGenerating(false);
    setErrorMessage(null);
  }, [claimReady, open, resumeReady]);

  // Keep the start date from going stale when the modal is left mounted
  // across midnight. Only refresh the default while the user hasn't edited it.
  React.useEffect(() => {
    if (!open) return;
    if (!startTouchedRef.current) setStartDate(todayISO());
  }, [open]);

  const reset = React.useCallback(() => {
    generationRequest.current += 1;
    startTouchedRef.current = false;
    setMode(null);
    setStep(0);
    setTrack(null);
    setTopic("");
    setSpecs("");
    setTimeframe("");
    setStartDate(todayISO());
    setEndDate("");
    setPastePlan("");
    setPasteTimeframe("");
    setPasteStartDate(todayISO());
    setPasteEndDate("");
    setFieldErrors({});
    setPasteErrors({});
    setErrorMessage(null);
    setQuota(null);
    setQuotaLoading(false);
    setQuotaError(null);
    setGenerating(false);
    setSaving(false);
  }, []);

  const close = React.useCallback(() => {
    if (generating) {
      continueInBackground();
    } else {
      clearBackgroundJob();
    }
    onClose();
    reset();
  }, [clearBackgroundJob, continueInBackground, generating, onClose, reset]);

  const mergeQuota = React.useCallback((result: LearningPlanQuotaResult) => {
    setQuota((current) => {
      const limit = typeof result.limit === "number" ? result.limit : current?.limit ?? DEFAULT_QUOTA_LIMIT;
      const remaining =
        typeof result.remaining === "number"
          ? Math.max(0, result.remaining)
          : current?.remaining ?? limit;
      const used = typeof result.used === "number" ? Math.max(0, result.used) : Math.max(0, limit - remaining);

      return {
        used,
        remaining,
        limit,
        resetDate: result.resetDate ?? current?.resetDate ?? null,
      };
    });
    setQuotaError(null);
  }, []);

  const refreshQuota = React.useCallback(async () => {
    try {
      const result = await getLearningPlanQuota();
      if (result.error) {
        setQuotaError("We couldn’t check your AI plan quota right now.");
        return;
      }
      mergeQuota(result);
    } catch {
      setQuotaError("We couldn’t check your AI plan quota right now.");
    }
  }, [mergeQuota]);

  React.useEffect(() => {
    if (!open) return;
    let cancelled = false;
    setQuotaLoading(true);
    setQuotaError(null);

    void getLearningPlanQuota()
      .then((result) => {
        if (cancelled) return;
        if (result.error) {
          setQuotaError("We couldn’t check your AI plan quota right now.");
          return;
        }
        mergeQuota(result);
      })
      .catch(() => {
        if (!cancelled) setQuotaError("We couldn’t check your AI plan quota right now.");
      })
      .finally(() => {
        if (!cancelled) setQuotaLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [mergeQuota, open]);

  const goTo = (nextStep: number) => {
    if (generating || nextStep > step) return;
    haptics.selection();
    setErrorMessage(null);
    setStep(nextStep);
  };

  const setTopicValue = (value: string) => {
    setTopic(value);
    setFieldErrors((current) => ({ ...current, topic: undefined }));
    setErrorMessage(null);
  };

  const setSpecsValue = (value: string) => {
    setSpecs(value);
    setFieldErrors((current) => ({ ...current, specs: undefined }));
    setErrorMessage(null);
  };

  const setTimeframeValue = (value: string) => {
    setTimeframe(value);
    setFieldErrors((current) => ({ ...current, timeframe: undefined }));
    setErrorMessage(null);
  };

  const setStartDateValue = (value: string) => {
    startTouchedRef.current = true;
    if (track && startDate && value && value !== startDate && isValidDateOnly(value)) {
      // Re-anchor generated dates to the edited start date so the plan stays
      // inside the window the user picks on the review step.
      const delta = diffDaysISO(startDate, value);
      setTrack((current) => (current ? shiftTrackDates(current, delta) : current));
    }
    setStartDate(value);
    setFieldErrors((current) => ({ ...current, dates: undefined }));
    setErrorMessage(null);
  };

  const setEndDateValue = (value: string) => {
    setEndDate(value);
    setFieldErrors((current) => ({ ...current, dates: undefined }));
    setErrorMessage(null);
  };

  /**
   * The same limits the server holds the input to, checked here so the
   * learner is told *which* field is wrong. The server's answer to a
   * rejected form is one generic message — "check your topic and dates" —
   * which sends people looking in the wrong box.
   */
  const validateDetails = (): boolean => {
    const nextErrors: FieldErrors = {};
    const trimmedTopic = topic.trim();
    const trimmedSpecs = specs.trim();
    const trimmedTimeframe = timeframe.trim();

    if (!trimmedTopic) {
      nextErrors.topic = "Tell us what you want to learn.";
    } else if (trimmedTopic.length > LEARNING_PLAN_LIMITS.topic) {
      nextErrors.topic = `Keep the topic under ${LEARNING_PLAN_LIMITS.topic.toLocaleString()} characters.`;
    }

    if (trimmedSpecs.length > LEARNING_PLAN_LIMITS.specs) {
      nextErrors.specs = `The specifications are over the ${LEARNING_PLAN_LIMITS.specs.toLocaleString()} character limit.`;
    }

    if (trimmedTimeframe.length > LEARNING_PLAN_LIMITS.timeframe) {
      nextErrors.timeframe = `Keep the time frame under ${LEARNING_PLAN_LIMITS.timeframe.toLocaleString()} characters.`;
    }

    if (!startDate) {
      nextErrors.dates = "Choose a start date.";
    } else if (endDate && endDate < startDate) {
      nextErrors.dates = "End date must be on or after the start date.";
    }

    setFieldErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) {
      haptics.error();
      toast.error(
        nextErrors.topic ??
          nextErrors.specs ??
          nextErrors.timeframe ??
          nextErrors.dates ??
          "Check the required fields."
      );
      return false;
    }
    return true;
  };

  const showActionError = (message: string) => {
    setErrorMessage(message);
    haptics.error();
    toast.error(message);
  };

  const handleGenerate = async () => {
    if (generating || !validateDetails()) return;

    if (quota?.remaining === 0) {
      const resetLabel = formatResetDate(quota.resetDate);
      const message = resetLabel
        ? `You’ve used today’s 5 AI plans. Your quota resets ${resetLabel}.`
        : "You’ve used today’s 5 AI plans. Try again after the quota resets.";
      showActionError(message);
      haptics.warning();
      return;
    }

    const requestId = generationRequest.current + 1;
    generationRequest.current = requestId;
    setErrorMessage(null);
    setTrack(null);
    setGenerating(true);
    setStep(1);
    haptics.impact();

    try {
      const input: LearningPlanInput = {
        topic: topic.trim(),
        specs: specs.trim(),
        timeframe: timeframe.trim(),
        startDate,
        endDate: endDate || null,
      };
      const { promise } = start(input);
      const result = await promise;

      if (generationRequest.current !== requestId) return;

      const hasQuotaUpdate = typeof result.remaining === "number" || result.resetDate !== undefined;
      if (hasQuotaUpdate) {
        mergeQuota({ remaining: result.remaining, resetDate: result.resetDate });
      }

      if (result.error || !result.track) {
        const message = actionMessage(
          result.code,
          "We couldn’t build your learning plan. Please try again."
        );
        setStep(0);
        showActionError(message);
        if (!hasQuotaUpdate) void refreshQuota();
        return;
      }

      setTrack(result.track);
      setStep(2);
      haptics.success();
    } catch {
      if (generationRequest.current !== requestId) return;
      setStep(0);
      showActionError("The AI planner is unavailable right now. Please try again in a moment.");
      void refreshQuota();
    } finally {
      if (generationRequest.current === requestId) setGenerating(false);
    }
  };

  const handleSave = async () => {
    if (saving || !track) return;
    if (!validateDetails()) return;

    setSaving(true);
    try {
      const result = await importTrack(track, startDate, endDate || null);
      if (result.error || !result.trackId) {
        // result.error is already user-facing (e.g. "Some steps fall outside the
        // selected date range.") — keep it instead of a generic save failure.
        showActionError(
          result.error ??
            actionMessage(undefined, "We couldn’t save this learning track. Please try again.")
        );
        void refreshQuota();
        return;
      }

      haptics.success();
      toast.success("Learning track created");
      close();
      beginNav();
      router.push(`/tracks/${result.trackId}`);
    } catch {
      showActionError("We couldn’t save this learning track. Please try again.");
      void refreshQuota();
    } finally {
      setSaving(false);
    }
  };

  const validatePaste = (): boolean => {
    const nextErrors: FieldErrors = {};
    const trimmedPlan = pastePlan.trim();
    const trimmedTimeframe = pasteTimeframe.trim();

    if (!trimmedPlan) {
      nextErrors.plan = "Paste your plan first.";
    } else if (trimmedPlan.length > LEARNING_PLAN_LIMITS.plan) {
      nextErrors.plan = `The plan is over the ${LEARNING_PLAN_LIMITS.plan.toLocaleString()} character limit.`;
    }
    if (trimmedTimeframe.length > LEARNING_PLAN_LIMITS.timeframe) {
      nextErrors.pasteTimeframe = `Keep the time frame under ${LEARNING_PLAN_LIMITS.timeframe.toLocaleString()} characters.`;
    }
    if (!pasteStartDate) {
      nextErrors.pasteDates = "Choose a start date.";
    } else if (pasteEndDate && pasteEndDate < pasteStartDate) {
      nextErrors.pasteDates = "End date must be on or after the start date.";
    }

    setPasteErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) {
      haptics.error();
      toast.error(
        nextErrors.plan ??
          nextErrors.pasteTimeframe ??
          nextErrors.pasteDates ??
          "Check the required fields."
      );
      return false;
    }
    return true;
  };

  const handleConvertPasted = async () => {
    if (generating || !validatePaste()) return;

    if (quota?.remaining === 0) {
      const resetLabel = formatResetDate(quota.resetDate);
      const message = resetLabel
        ? `You’ve used today’s 5 AI plans. Your quota resets ${resetLabel}.`
        : "You’ve used today’s 5 AI plans. Try again after the quota resets.";
      showActionError(message);
      haptics.warning();
      return;
    }

    const requestId = generationRequest.current + 1;
    generationRequest.current = requestId;
    setErrorMessage(null);
    setTrack(null);
    setGenerating(true);
    setStep(1);
    haptics.impact();

    try {
      const result = await convertPastedTrack({
        plan: pastePlan.trim(),
        timeframe: pasteTimeframe.trim(),
        startDate: pasteStartDate,
        endDate: pasteEndDate || null,
      });

      if (generationRequest.current !== requestId) return;

      const hasQuotaUpdate = typeof result.remaining === "number" || result.resetDate !== undefined;
      if (hasQuotaUpdate) {
        mergeQuota({ remaining: result.remaining, resetDate: result.resetDate });
      }

      if (result.error || !result.track) {
        const message = actionMessage(
          result.code,
          "We couldn’t format your plan. Please try again."
        );
        setStep(0);
        showActionError(message);
        if (!hasQuotaUpdate) void refreshQuota();
        return;
      }

      startTouchedRef.current = true;
      setStartDate(pasteStartDate);
      setEndDate(pasteEndDate);
      setTopic("Pasted plan");
      setSpecs(pastePlan.trim());
      setTimeframe(pasteTimeframe.trim());
      setTrack(result.track);
      setStep(2);
      haptics.success();
    } catch {
      if (generationRequest.current !== requestId) return;
      setStep(0);
      showActionError("The AI planner is unavailable right now. Please try again in a moment.");
      void refreshQuota();
    } finally {
      if (generationRequest.current === requestId) setGenerating(false);
    }
  };

  const chooseMode = (nextMode: Exclude<CreateMode, null>) => {
    haptics.selection();
    setMode(nextMode);
    setErrorMessage(null);
    setStep(0);
  };

  const handleSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (mode === null) return;
    if (mode === "ai" && step === 0) void handleGenerate();
    if (mode === "paste" && step === 0) void handleConvertPasted();
    if (step === 2) void handleSave();
  };

  const currentSteps = mode === "paste" ? PASTE_STEPS : AI_STEPS;
  const stepperIndex = mode === "paste" ? (step === 0 ? 0 : 1) : step;

  const totalItems = track?.phases.reduce((count, phase) => count + phase.items.length, 0) ?? 0;
  const stepMotion = reduceMotion
    ? { initial: false, animate: { opacity: 1 }, exit: { opacity: 0 }, transition: { duration: 0 } }
    : { ...blurIn, transition: blurInTransition };

  return (
    <FormSheet
      open={open}
      onClose={close}
      title="Create learning track"
      headerRight={<QuotaHeader quota={quota} loading={quotaLoading} error={quotaError} />}
    >
      <form onSubmit={handleSubmit} className="space-y-5">
        {mode !== null && (
          <div className="flex items-center gap-1.5" aria-label="Learning plan steps">
            {currentSteps.map((label, index) => {
              const active = index === stepperIndex;
              const complete = index < stepperIndex;
              const canReturn = index === 0 && index < stepperIndex && !generating;
              return (
                <button
                  key={label}
                  type="button"
                  onClick={() => canReturn && goTo(0)}
                  disabled={!canReturn}
                  aria-current={active ? "step" : undefined}
                  className={cn(
                    "flex min-h-9 items-center gap-1.5 rounded-full px-2.5 py-1 text-2xs font-medium transition-colors",
                    active
                      ? "border border-white/25 bg-white/12 text-foreground"
                      : complete
                        ? "border border-transparent text-foreground/80"
                        : "border border-transparent text-muted-foreground",
                    canReturn && "hover:bg-white/5"
                  )}
                >
                  <span
                    className={cn(
                      "flex h-4 w-4 items-center justify-center rounded-full text-[10px] font-semibold tabular-nums",
                      complete
                        ? "bg-success text-black"
                        : active
                          ? "bg-white text-black"
                          : "bg-white/10 text-muted-foreground"
                    )}
                  >
                    {complete ? <Check className="h-2.5 w-2.5" /> : index + 1}
                  </span>
                  {label}
                </button>
              );
            })}
          </div>
        )}

        <AnimatePresence mode="wait" initial={false}>
          {mode === null && (
            <motion.div key="mode" {...stepMotion} className="space-y-4">
              <div className="space-y-1.5">
                <h3 className="text-sm font-semibold text-foreground">1 · How do you want to start?</h3>
                <p className="text-xs leading-relaxed text-muted-foreground">
                  Let Traqen design a plan for you, or paste a plan you already have and let AI format it into a track.
                </p>
              </div>
              <div className="grid gap-3">
                <ModeCard
                  icon={<Sparkles className="h-4 w-4" />}
                  title="AI-assisted plan"
                  description="Tell us what you want to learn and Traqen builds a full, paced course with instructions for every step."
                  onClick={() => chooseMode("ai")}
                />
                <ModeCard
                  icon={<ClipboardPaste className="h-4 w-4" />}
                  title="I have a plan"
                  description="Paste your notes, syllabus or outline. AI formats it into a track, keeping your structure and wording."
                  onClick={() => chooseMode("paste")}
                />
              </div>
            </motion.div>
          )}

          {mode === "ai" && step === 0 && (
            <motion.div key="details" {...stepMotion} className="space-y-4">
              <div className="flex items-start justify-between gap-3">
                <div className="space-y-1.5">
                  <h3 className="text-sm font-semibold text-foreground">1 · Tell us what you want to learn</h3>
                  <p className="text-xs leading-relaxed text-muted-foreground">
                    Give Traqen a direction and its in-app AI planner will turn it into a paced, actionable track.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => { setMode(null); setErrorMessage(null); }}
                  className="focus-ring shrink-0 rounded-field px-2 py-1 text-2xs font-medium text-muted-foreground transition-colors hover:text-foreground"
                >
                  Change mode
                </button>
              </div>

              <div className="space-y-3">
                <div>
                  <label htmlFor="trk-topic" className="mb-1 block text-xs font-medium text-muted-foreground">
                    What do you want to learn? <span className="text-danger">*</span>
                  </label>
                  <input
                    id="trk-topic"
                    value={topic}
                    onChange={(event) => setTopicValue(event.target.value)}
                    maxLength={LEARNING_PLAN_LIMITS.topic}
                    placeholder="e.g. Web development, machine learning, piano…"
                    className={cn(inputClass, fieldErrors.topic && "border-danger/70")}
                    aria-invalid={Boolean(fieldErrors.topic)}
                    aria-describedby="trk-topic-count"
                    autoComplete="off"
                  />
                  <p
                    id="trk-topic-count"
                    className="mt-1 text-right font-mono text-2xs tabular-nums text-muted-foreground/70"
                  >
                    {topic.length.toLocaleString()} /{" "}
                    {LEARNING_PLAN_LIMITS.topic.toLocaleString()}
                  </p>
                  {fieldErrors.topic && (
                    <p id="trk-topic-error" className="mt-1 text-2xs text-danger">
                      {fieldErrors.topic}
                    </p>
                  )}
                </div>

                <div>
                  <label htmlFor="trk-specs" className="mb-1 block text-xs font-medium text-muted-foreground">
                    Specifications and suggestions <span className="font-normal text-muted-foreground/60">(optional)</span>
                  </label>
                  <textarea
                    id="trk-specs"
                    value={specs}
                    onChange={(event) => setSpecsValue(event.target.value)}
                    maxLength={LEARNING_PLAN_LIMITS.specs}
                    placeholder="e.g. 2 hrs/day, focus on React, include projects…"
                    rows={3}
                    className={cn(
                      inputClass,
                      "resize-y leading-relaxed",
                      fieldErrors.specs && "border-danger/70"
                    )}
                    aria-invalid={Boolean(fieldErrors.specs)}
                    aria-describedby="trk-specs-count"
                  />
                  {/* The count is here so a paste that runs into the limit is
                      visible rather than silently cut short. */}
                  <p
                    id="trk-specs-count"
                    className={cn(
                      "mt-1 text-right font-mono text-2xs tabular-nums",
                      specs.length >= LEARNING_PLAN_LIMITS.specs
                        ? "text-warning"
                        : "text-muted-foreground/70"
                    )}
                  >
                    {specs.length.toLocaleString()} /{" "}
                    {LEARNING_PLAN_LIMITS.specs.toLocaleString()}
                  </p>
                  {fieldErrors.specs && (
                    <p id="trk-specs-error" className="mt-1 text-2xs text-danger">
                      {fieldErrors.specs}
                    </p>
                  )}
                </div>

                <div>
                  <label htmlFor="trk-time" className="mb-1 block text-xs font-medium text-muted-foreground">
                    Time frame <span className="font-normal text-muted-foreground/60">(optional)</span>
                  </label>
                  <input
                    id="trk-time"
                    value={timeframe}
                    onChange={(event) => setTimeframeValue(event.target.value)}
                    maxLength={LEARNING_PLAN_LIMITS.timeframe}
                    placeholder="e.g. 6 weeks, 3 months, or exam-ready"
                    className={cn(inputClass, fieldErrors.timeframe && "border-danger/70")}
                    aria-invalid={Boolean(fieldErrors.timeframe)}
                    autoComplete="off"
                  />
                  {fieldErrors.timeframe && (
                    <p className="mt-1 text-2xs text-danger">{fieldErrors.timeframe}</p>
                  )}
                </div>

                <fieldset>
                  <legend className="mb-1 block text-xs font-medium text-muted-foreground">Plan date range</legend>
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div>
                      <label htmlFor="track-start" className="mb-1 block text-2xs text-muted-foreground/80">
                        Start date <span className="text-danger">*</span>
                      </label>
                      <div className="relative">
                        <CalendarDays className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
                        <input
                          id="track-start"
                          type="date"
                          value={startDate}
                          onChange={(event) => setStartDateValue(event.target.value)}
                          className="glass-input h-11 w-full rounded-field px-3 pl-9 text-base text-foreground [color-scheme:dark] md:h-10 md:text-sm"
                          aria-invalid={Boolean(fieldErrors.dates)}
                        />
                      </div>
                    </div>
                    <div>
                      <label htmlFor="track-end" className="mb-1 block text-2xs text-muted-foreground/80">
                        End date <span className="font-normal text-muted-foreground/60">(optional)</span>
                      </label>
                      <div className="relative">
                        <CalendarDays className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
                        <input
                          id="track-end"
                          type="date"
                          value={endDate}
                          min={startDate || undefined}
                          onChange={(event) => setEndDateValue(event.target.value)}
                          className="glass-input h-11 w-full rounded-field px-3 pl-9 text-base text-foreground [color-scheme:dark] md:h-10 md:text-sm"
                          aria-invalid={Boolean(fieldErrors.dates)}
                          aria-describedby={fieldErrors.dates ? "trk-dates-error" : undefined}
                        />
                      </div>
                    </div>
                  </div>
                  {fieldErrors.dates && (
                    <p id="trk-dates-error" className="mt-1 text-2xs text-danger">
                      {fieldErrors.dates}
                    </p>
                  )}
                </fieldset>
              </div>

              {errorMessage && <InlineError message={errorMessage} />}

              <motion.button
                whileTap={reduceMotion ? undefined : { scale: 0.97 }}
                type="submit"
                disabled={generating || quota?.remaining === 0}
                className="glass-btn-base glass-btn-primary h-11 w-full gap-2 rounded-field text-sm disabled:cursor-not-allowed disabled:opacity-50"
              >
                <Sparkles className="h-4 w-4" />
                {quota?.remaining === 0 ? "Daily quota reached" : "Build my learning plan"}
                <ArrowRight className="h-3.5 w-3.5" />
              </motion.button>
            </motion.div>
          )}

          {mode === "paste" && step === 0 && (
            <motion.div key="paste" {...stepMotion} className="space-y-4">
              <div className="flex items-start justify-between gap-3">
                <div className="space-y-1.5">
                  <h3 className="text-sm font-semibold text-foreground">1 · Paste your plan</h3>
                  <p className="text-xs leading-relaxed text-muted-foreground">
                    Paste notes, a syllabus or an outline. AI formats it into a track, keeping your phases, steps and wording.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => { setMode(null); setErrorMessage(null); }}
                  className="focus-ring shrink-0 rounded-field px-2 py-1 text-2xs font-medium text-muted-foreground transition-colors hover:text-foreground"
                >
                  Change mode
                </button>
              </div>

              <div className="space-y-3">
                <div>
                  <label htmlFor="trk-paste-plan" className="mb-1 block text-xs font-medium text-muted-foreground">
                    Your plan <span className="text-danger">*</span>
                  </label>
                  <textarea
                    id="trk-paste-plan"
                    value={pastePlan}
                    onChange={(event) => {
                      setPastePlan(event.target.value);
                      setPasteErrors((current) => ({ ...current, plan: undefined }));
                      setErrorMessage(null);
                    }}
                    maxLength={LEARNING_PLAN_LIMITS.plan}
                    placeholder="Paste your syllabus, course outline, notes or study plan here…"
                    rows={8}
                    className={cn(
                      inputClass,
                      "resize-y leading-relaxed",
                      pasteErrors.plan && "border-danger/70"
                    )}
                    aria-invalid={Boolean(pasteErrors.plan)}
                    aria-describedby="trk-paste-count"
                  />
                  <p
                    id="trk-paste-count"
                    className={cn(
                      "mt-1 text-right font-mono text-2xs tabular-nums",
                      pastePlan.length >= LEARNING_PLAN_LIMITS.plan
                        ? "text-warning"
                        : "text-muted-foreground/70"
                    )}
                  >
                    {pastePlan.length.toLocaleString()} /{" "}
                    {LEARNING_PLAN_LIMITS.plan.toLocaleString()}
                  </p>
                  {pasteErrors.plan && (
                    <p className="mt-1 text-2xs text-danger">{pasteErrors.plan}</p>
                  )}
                </div>

                <div>
                  <label htmlFor="trk-paste-time" className="mb-1 block text-xs font-medium text-muted-foreground">
                    Time frame <span className="font-normal text-muted-foreground/60">(optional)</span>
                  </label>
                  <input
                    id="trk-paste-time"
                    value={pasteTimeframe}
                    onChange={(event) => {
                      setPasteTimeframe(event.target.value);
                      setPasteErrors((current) => ({ ...current, pasteTimeframe: undefined }));
                      setErrorMessage(null);
                    }}
                    maxLength={LEARNING_PLAN_LIMITS.timeframe}
                    placeholder="e.g. 6 weeks, 3 months, or exam-ready"
                    className={cn(inputClass, pasteErrors.pasteTimeframe && "border-danger/70")}
                    aria-invalid={Boolean(pasteErrors.pasteTimeframe)}
                    autoComplete="off"
                  />
                  {pasteErrors.pasteTimeframe && (
                    <p className="mt-1 text-2xs text-danger">{pasteErrors.pasteTimeframe}</p>
                  )}
                </div>

                <fieldset>
                  <legend className="mb-1 block text-xs font-medium text-muted-foreground">Plan date range</legend>
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div>
                      <label htmlFor="paste-start" className="mb-1 block text-2xs text-muted-foreground/80">
                        Start date <span className="text-danger">*</span>
                      </label>
                      <div className="relative">
                        <CalendarDays className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
                        <input
                          id="paste-start"
                          type="date"
                          value={pasteStartDate}
                          onChange={(event) => {
                            setPasteStartDate(event.target.value);
                            setPasteErrors((current) => ({ ...current, pasteDates: undefined }));
                          }}
                          className="glass-input h-11 w-full rounded-field px-3 pl-9 text-base text-foreground [color-scheme:dark] md:h-10 md:text-sm"
                          aria-invalid={Boolean(pasteErrors.pasteDates)}
                        />
                      </div>
                    </div>
                    <div>
                      <label htmlFor="paste-end" className="mb-1 block text-2xs text-muted-foreground/80">
                        End date <span className="font-normal text-muted-foreground/60">(optional)</span>
                      </label>
                      <div className="relative">
                        <CalendarDays className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
                        <input
                          id="paste-end"
                          type="date"
                          value={pasteEndDate}
                          min={pasteStartDate || undefined}
                          onChange={(event) => {
                            setPasteEndDate(event.target.value);
                            setPasteErrors((current) => ({ ...current, pasteDates: undefined }));
                          }}
                          className="glass-input h-11 w-full rounded-field px-3 pl-9 text-base text-foreground [color-scheme:dark] md:h-10 md:text-sm"
                          aria-invalid={Boolean(pasteErrors.pasteDates)}
                        />
                      </div>
                    </div>
                  </div>
                  {pasteErrors.pasteDates && (
                    <p className="mt-1 text-2xs text-danger">{pasteErrors.pasteDates}</p>
                  )}
                </fieldset>
              </div>

              {errorMessage && <InlineError message={errorMessage} />}

              <motion.button
                whileTap={reduceMotion ? undefined : { scale: 0.97 }}
                type="submit"
                disabled={generating || quota?.remaining === 0}
                className="glass-btn-base glass-btn-primary h-11 w-full gap-2 rounded-field text-sm disabled:cursor-not-allowed disabled:opacity-50"
              >
                <Sparkles className="h-4 w-4" />
                {quota?.remaining === 0 ? "Daily quota reached" : "Format my plan"}
                <ArrowRight className="h-3.5 w-3.5" />
              </motion.button>
              <p className="text-center text-2xs text-muted-foreground/60">
                Uses 1 of your daily AI plan slots.
              </p>
            </motion.div>
          )}

          {step === 1 && (
            <motion.div key="generating" {...stepMotion}>
              <PlanGenerationLoader
                topic={mode === "paste" ? "your pasted plan" : topic}
                onContinueInBackground={mode === "ai" ? close : undefined}
              />
            </motion.div>
          )}

          {step === 2 && track && (
            <motion.div key="review" {...stepMotion} className="space-y-4">
              <div className="space-y-1.5">
                <h3 className="text-sm font-semibold text-foreground">
                  {mode === "paste" ? "2" : "3"} · Review and save
                </h3>
                <p className="text-xs leading-relaxed text-muted-foreground">
                  Your plan is ready. Review the milestones, confirm the date range, and start tracking.
                </p>
              </div>

              <div className="rounded-card glass-section space-y-3 p-4">
                <div>
                  <p className="text-sm font-semibold text-foreground">{track.track_title}</p>
                  {track.description && (
                    <p className="mt-1 text-xs leading-relaxed text-muted-foreground">{track.description}</p>
                  )}
                </div>
                <div className="flex flex-wrap gap-1.5">
                  <span className="rounded-full border border-white/15 bg-white/5 px-2.5 py-0.5 font-mono text-2xs tabular-nums text-foreground/80">
                    {track.phases.length} phases
                  </span>
                  <span className="rounded-full border border-white/15 bg-white/5 px-2.5 py-0.5 font-mono text-2xs tabular-nums text-foreground/80">
                    {totalItems} steps
                  </span>
                </div>
                <div className="max-h-64 space-y-3 overflow-y-auto border-t border-border pt-3">
                  {track.phases.map((phase, phaseIndex) => (
                    <div key={`${phase.title}-${phaseIndex}`}>
                      <p className="text-2xs font-semibold uppercase tracking-wide text-muted-foreground">
                        {phase.title}
                      </p>
                      {phase.description && (
                        <p className="mt-0.5 line-clamp-2 text-2xs leading-relaxed text-muted-foreground/70">
                          {phase.description}
                        </p>
                      )}
                      <ul className="mt-1 space-y-1.5 pl-3">
                        {phase.items.map((item, itemIndex) => (
                          <li key={`${item.title}-${itemIndex}`}>
                            <div className="flex items-baseline gap-2 text-xs text-foreground/85">
                              <span className="h-1 w-1 shrink-0 translate-y-[-1px] rounded-full bg-white/40" />
                              <span className="min-w-0 flex-1">{item.title}</span>
                            </div>
                            {item.description && (
                              <p className="mt-0.5 line-clamp-2 pl-3 text-2xs leading-relaxed text-muted-foreground/80">
                                {item.description}
                              </p>
                            )}
                          </li>
                        ))}
                      </ul>
                    </div>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label htmlFor="review-start" className="mb-1 block text-2xs font-medium text-muted-foreground">
                    Start date
                  </label>
                  <input
                    id="review-start"
                    type="date"
                    value={startDate}
                    onChange={(event) => setStartDateValue(event.target.value)}
                    className="glass-input h-11 w-full rounded-field px-3 text-base text-foreground [color-scheme:dark] md:h-10 md:text-sm"
                  />
                </div>
                <div>
                  <label htmlFor="review-end" className="mb-1 block text-2xs font-medium text-muted-foreground">
                    End date <span className="font-normal text-muted-foreground/60">(optional)</span>
                  </label>
                  <input
                    id="review-end"
                    type="date"
                    value={endDate}
                    min={startDate || undefined}
                    onChange={(event) => setEndDateValue(event.target.value)}
                    className="glass-input h-11 w-full rounded-field px-3 text-base text-foreground [color-scheme:dark] md:h-10 md:text-sm"
                  />
                </div>
              </div>

              {errorMessage && <InlineError message={errorMessage} />}

              <div className="flex justify-between gap-3">
                <motion.button
                  whileTap={reduceMotion ? undefined : { scale: 0.97 }}
                  type="button"
                  onClick={() => goTo(0)}
                  disabled={saving}
                  className="glass-btn-base glass-btn-ghost h-10 gap-2 rounded-field px-3 text-sm text-muted-foreground disabled:opacity-50"
                >
                  <ArrowLeft className="h-3.5 w-3.5" /> Back
                </motion.button>
                <motion.button
                  whileTap={reduceMotion ? undefined : { scale: 0.97 }}
                  type="submit"
                  disabled={saving}
                  className="glass-btn-base glass-btn-primary h-10 gap-2 rounded-field px-5 text-sm disabled:opacity-60"
                >
                  {saving ? <Spinner /> : <Check className="h-4 w-4" />}
                  {saving ? "Saving…" : "Start tracking"}
                </motion.button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </form>
    </FormSheet>
  );
}

function ModeCard({
  icon,
  title,
  description,
  onClick,
}: {
  icon: React.ReactNode;
  title: string;
  description: string;
  onClick: () => void;
}) {
  return (
    <motion.button
      whileTap={{ scale: 0.98 }}
      type="button"
      onClick={onClick}
      className="focus-ring glass-btn-base flex w-full items-start gap-3 rounded-card border border-white/12 bg-white/[0.04] p-4 text-left transition-colors hover:bg-white/[0.07]"
    >
      <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-field bg-white/8 text-foreground">
        {icon}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-sm font-semibold text-foreground">{title}</span>
        <span className="mt-0.5 block text-xs leading-relaxed text-muted-foreground">
          {description}
        </span>
      </span>
      <ArrowRight className="mt-1 h-3.5 w-3.5 shrink-0 text-muted-foreground" />
    </motion.button>
  );
}

function QuotaHeader({
  quota,
  loading,
  error,
}: {
  quota: QuotaState | null;
  loading: boolean;
  error: string | null;
}) {
  const label = loading
    ? "AI · …"
    : error
      ? "AI · unavailable"
    : quota
      ? `AI · ${quota.remaining}/${quota.limit} left`
      : "AI · 5/day";
  const description = error
    ? "AI plan quota is temporarily unavailable"
    : quota
      ? `${quota.remaining} of ${quota.limit} AI plans remain today`
      : "Five AI plans per UTC day";

  return (
    <span
      className={cn(
        "max-w-[7.5rem] shrink-0 truncate rounded-full border px-2 py-1 text-[10px] font-medium tabular-nums",
        error ? "border-danger-border/60 text-danger" : "border-white/15 bg-white/5 text-muted-foreground"
      )}
      role="status"
      aria-live="polite"
      aria-label={description}
      title={description}
    >
      {label}
    </span>
  );
}

function InlineError({ message }: { message: string }) {
  return (
    <p
      role="alert"
      className="rounded-field border border-danger-border/70 bg-danger-soft/60 px-3 py-2 text-xs leading-relaxed text-danger"
    >
      {message}
    </p>
  );
}
