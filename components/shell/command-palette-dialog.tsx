"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import {
  Briefcase,
  CalendarDays,
  CornerDownLeft,
  Flag,
  GraduationCap,
  Hash,
  ListChecks,
  LoaderCircle,
  Plus,
  Search,
  StickyNote,
  Trophy,
  type LucideIcon,
} from "lucide-react";
import { ModalShell } from "@/components/shared/modal-shell";
import { useIsMobile } from "@/lib/hooks";
import { haptics } from "@/lib/haptics";
import { cn } from "@/lib/utils";
import { diffDaysISO, formatShortDate, isValidDateOnly, todayISO } from "@/lib/dates";
import {
  parseQuickCapture,
  type SearchResult,
  type SearchResultType,
} from "@/lib/search";

const TYPE_META: Record<SearchResultType, { icon: LucideIcon; label: string }> = {
  task: { icon: ListChecks, label: "Task" },
  note: { icon: StickyNote, label: "Note" },
  job: { icon: Briefcase, label: "Job" },
  hackathon: { icon: Trophy, label: "Hackathon" },
  track: { icon: GraduationCap, label: "Track" },
};

const SEARCH_DEBOUNCE_MS = 200;

function dueLabel(dueISO: string, today: string): string {
  const days = diffDaysISO(today, dueISO);
  if (days === 0) return "Today";
  if (days === 1) return "Tomorrow";
  return formatShortDate(dueISO);
}

export function CommandPaletteDialog({
  open,
  initialCapture = false,
  onClose,
}: {
  open: boolean;
  initialCapture?: boolean;
  onClose: () => void;
}) {
  const router = useRouter();
  const isMobile = useIsMobile();

  const [query, setQuery] = React.useState("");
  const [captureMode, setCaptureMode] = React.useState(initialCapture);
  const [results, setResults] = React.useState<SearchResult[]>([]);
  const [loading, setLoading] = React.useState(false);
  const [searchError, setSearchError] = React.useState(false);
  const [activeIndex, setActiveIndex] = React.useState(0);
  const [submitting, setSubmitting] = React.useState(false);

  const inputRef = React.useRef<HTMLInputElement>(null);
  const listRef = React.useRef<HTMLDivElement>(null);
  const wasOpenRef = React.useRef(false);

  const today = todayISO();
  const trimmed = query.trim();
  const parsed = React.useMemo(
    () => parseQuickCapture(trimmed, today),
    [trimmed, today]
  );
  const isCapture = captureMode || query.startsWith(">");

  // Reset state each time the palette opens, and honor a capture-mode request.
  React.useEffect(() => {
    if (open && !wasOpenRef.current) {
      setQuery("");
      setCaptureMode(initialCapture);
      setResults([]);
      setSearchError(false);
      setActiveIndex(0);
      setSubmitting(false);
      const timer = window.setTimeout(() => inputRef.current?.focus(), 0);
      wasOpenRef.current = true;
      return () => window.clearTimeout(timer);
    }
    if (!open) wasOpenRef.current = false;
  }, [open, initialCapture]);

  // Debounced search with abort of the previous request.
  React.useEffect(() => {
    if (!open || isCapture || !trimmed) {
      setResults([]);
      setLoading(false);
      setSearchError(false);
      return;
    }
    const controller = new AbortController();
    setLoading(true);
    const timer = window.setTimeout(async () => {
      try {
        const res = await fetch(`/api/search?q=${encodeURIComponent(trimmed)}`, {
          signal: controller.signal,
          headers: { Accept: "application/json" },
        });
        const data = await res.json().catch(() => null);
        if (!res.ok || !Array.isArray(data?.results)) {
          setSearchError(true);
          setResults([]);
        } else {
          setSearchError(false);
          setResults(data.results as SearchResult[]);
        }
      } catch (err) {
        if ((err as { name?: string })?.name === "AbortError") return;
        setSearchError(true);
        setResults([]);
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }, SEARCH_DEBOUNCE_MS);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [open, isCapture, trimmed]);

  const showQuickAdd = trimmed.length > 0;
  const visibleResults = React.useMemo(
    () => (isCapture ? [] : results),
    [isCapture, results]
  );
  const optionCount = (showQuickAdd ? 1 : 0) + visibleResults.length;

  // Keep the highlighted row in range when the list shrinks or mode changes.
  React.useEffect(() => {
    setActiveIndex((prev) => {
      if (optionCount === 0) return 0;
      return Math.min(prev, optionCount - 1);
    });
  }, [optionCount]);

  React.useEffect(() => {
    if (!open) return;
    const el = listRef.current?.querySelector<HTMLElement>(`[data-index="${activeIndex}"]`);
    el?.scrollIntoView({ block: "nearest" });
  }, [activeIndex, open]);

  const close = React.useCallback(() => {
    if (submitting) return;
    haptics.close();
    onClose();
  }, [onClose, submitting]);

  const submitQuickAdd = React.useCallback(async () => {
    if (!trimmed || submitting) return;
    setSubmitting(true);
    haptics.impact();
    try {
      const res = await fetch("/api/quick-capture", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text: trimmed, todayISO: today }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.task) {
        toast.error(data?.error ?? "Unable to add that task. Please try again.");
        haptics.error();
        return;
      }
      toast.success("Task added", { description: data.task.title });
      haptics.success();
      setQuery("");
      router.refresh();
      onClose();
    } catch {
      toast.error("Unable to add that task. Check your connection and try again.");
      haptics.error();
    } finally {
      setSubmitting(false);
    }
  }, [trimmed, submitting, today, router, onClose]);

  const openResult = React.useCallback(
    (result: SearchResult) => {
      haptics.tap();
      router.push(result.href);
      onClose();
    },
    [router, onClose]
  );

  const activate = React.useCallback(
    (index: number) => {
      if (showQuickAdd && index === 0) {
        void submitQuickAdd();
        return;
      }
      const result = visibleResults[showQuickAdd ? index - 1 : index];
      if (result) openResult(result);
    },
    [showQuickAdd, visibleResults, submitQuickAdd, openResult]
  );

  const onInputKeyDown = (event: React.KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "Tab") {
      event.preventDefault();
      setCaptureMode((prev) => !prev);
      setActiveIndex(0);
      return;
    }
    if (event.key === "ArrowDown") {
      event.preventDefault();
      if (optionCount > 0) setActiveIndex((prev) => (prev + 1) % optionCount);
      return;
    }
    if (event.key === "ArrowUp") {
      event.preventDefault();
      if (optionCount > 0) setActiveIndex((prev) => (prev - 1 + optionCount) % optionCount);
      return;
    }
    if (event.key === "Enter") {
      event.preventDefault();
      activate(activeIndex);
      return;
    }
    if (event.key === "Escape") {
      event.preventDefault();
      close();
    }
  };

  const dueValid = parsed.due_date && isValidDateOnly(parsed.due_date);
  const hasChips = Boolean(dueValid || parsed.priority || parsed.category);

  return (
    <ModalShell
      open={open}
      onClose={close}
      variant={isMobile ? "sheet" : "centered"}
      panelClassName={isMobile ? undefined : "md:max-w-[560px] md:max-h-[70dvh]"}
    >
      <div className="flex min-h-0 flex-1 flex-col">
        {/* Search / capture input — faint lime outline and text */}
        <div className="mx-3 mt-3 flex items-center gap-3 rounded-field border border-accent/25 bg-accent-soft/50 px-4 py-2 transition-colors focus-within:border-accent/45 focus-within:bg-accent-soft/80">
          <Search className="h-4 w-4 shrink-0 text-accent/70" strokeWidth={1.75} aria-hidden />
          <input
            ref={inputRef}
            type="text"
            role="combobox"
            aria-expanded={optionCount > 0}
            aria-controls="command-palette-list"
            aria-autocomplete="list"
            aria-activedescendant={
              optionCount > 0 ? `command-palette-option-${activeIndex}` : undefined
            }
            aria-label={isCapture ? "Quick add task" : "Search or add a task"}
            value={query}
            onChange={(e) => {
              const value = e.target.value;
              if (value.startsWith(">")) {
                setCaptureMode(true);
                setQuery(value.slice(1).trimStart());
              } else {
                setQuery(value);
              }
              setActiveIndex(0);
            }}
            onKeyDown={onInputKeyDown}
            placeholder={
              isCapture
                ? "Add a task… try “pay rent tomorrow !high #work”"
                : "Search or add a task…  “>” for quick add"
            }
            autoComplete="off"
            spellCheck={false}
            disabled={submitting}
            className="min-h-11 min-w-0 flex-1 bg-transparent text-base text-accent outline-none placeholder:text-accent/45 focus:outline-none focus-visible:outline-none"
          />
          {isCapture && (
            <span className="shrink-0 rounded-full border border-white/15 bg-white/5 px-2 py-0.5 text-2xs font-medium text-muted-foreground">
              Quick add
            </span>
          )}
          {loading && !isCapture && (
            <LoaderCircle className="h-4 w-4 shrink-0 animate-spin text-muted-foreground" aria-hidden />
          )}
        </div>

        <div className="mx-4 h-px shrink-0 bg-white/[0.08]" aria-hidden />


        {/* Live parse preview in capture mode */}
        {isCapture && showQuickAdd && hasChips && (
          <div className="flex flex-wrap items-center gap-1.5 px-4 pt-3 text-2xs">
            {dueValid && (
              <span className="inline-flex items-center gap-1 rounded-full border border-white/15 bg-white/5 px-2 py-0.5 text-muted-foreground">
                <CalendarDays className="h-3 w-3" aria-hidden />
                {dueLabel(parsed.due_date!, today)}
              </span>
            )}
            {parsed.priority && (
              <span className="inline-flex items-center gap-1 rounded-full border border-white/15 bg-white/5 px-2 py-0.5 text-muted-foreground">
                <Flag className="h-3 w-3" aria-hidden />
                {parsed.priority}
              </span>
            )}
            {parsed.category && (
              <span className="inline-flex items-center gap-1 rounded-full border border-white/15 bg-white/5 px-2 py-0.5 text-muted-foreground">
                <Hash className="h-3 w-3" aria-hidden />
                {parsed.category}
              </span>
            )}
          </div>
        )}

        {/* Results list */}
        <div
          ref={listRef}
          id="command-palette-list"
          role="listbox"
          aria-label="Search results"
          className="min-h-0 flex-1 overflow-y-auto px-2 py-2"
        >
          {optionCount === 0 && !trimmed && (
            <div className="px-3 py-6 text-center text-xs leading-relaxed text-muted-foreground">
              Search tasks, notes, jobs, hackathons and tracks.
              <br />
              Start typing to quick-add a task — Enter adds it.
            </div>
          )}

          {showQuickAdd && (
            <button
              type="button"
              id="command-palette-option-0"
              role="option"
              aria-selected={activeIndex === 0}
              data-index={0}
              onMouseEnter={() => setActiveIndex(0)}
              onClick={() => void submitQuickAdd()}
              disabled={submitting}
              className={cn(
                "flex min-h-11 w-full items-center gap-3 rounded-field px-3 py-2 text-left transition-colors",
                activeIndex === 0 ? "bg-white/[0.08]" : "hover:bg-white/[0.05]",
                submitting && "opacity-60"
              )}
            >
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-field bg-white/[0.06] text-muted-foreground">
                {submitting ? (
                  <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden />
                ) : (
                  <Plus className="h-4 w-4" strokeWidth={1.75} aria-hidden />
                )}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-medium text-foreground">
                  {isCapture ? "Add task" : "Quick add task"}: {parsed.title || trimmed}
                </span>
                <span className="block truncate text-2xs text-muted-foreground">
                  {parsed.due_date ? dueLabel(parsed.due_date, today) : "No due date"}
                  {parsed.priority ? ` · ${parsed.priority}` : ""}
                  {parsed.category ? ` · #${parsed.category}` : ""}
                </span>
              </span>
              <CornerDownLeft className="h-3.5 w-3.5 shrink-0 text-muted-foreground/70" aria-hidden />
            </button>
          )}

          {!isCapture && visibleResults.length > 0 && (
            <div className="mt-1 flex flex-col gap-0.5">
              {visibleResults.map((result, i) => {
                const index = showQuickAdd ? i + 1 : i;
                const meta = TYPE_META[result.type];
                const Icon = meta.icon;
                const active = activeIndex === index;
                return (
                  <button
                    key={result.id}
                    type="button"
                    id={`command-palette-option-${index}`}
                    role="option"
                    aria-selected={active}
                    data-index={index}
                    onMouseEnter={() => setActiveIndex(index)}
                    onClick={() => openResult(result)}
                    className={cn(
                      "flex min-h-11 w-full items-center gap-3 rounded-field px-3 py-2 text-left transition-colors",
                      active ? "bg-white/[0.08]" : "hover:bg-white/[0.05]"
                    )}
                  >
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-field bg-white/[0.06] text-muted-foreground">
                      <Icon className="h-4 w-4" strokeWidth={1.75} aria-hidden />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-medium text-foreground">
                        {result.title}
                      </span>
                      <span className="block truncate text-2xs text-muted-foreground">
                        {meta.label}
                        {result.subtitle ? ` · ${result.subtitle}` : ""}
                      </span>
                    </span>
                    {result.date && isValidDateOnly(result.date.slice(0, 10)) && result.type !== "note" && (
                      <span className="shrink-0 text-2xs tabular-nums text-muted-foreground">
                        {formatShortDate(result.date.slice(0, 10))}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          )}

          {!isCapture && trimmed && !loading && !searchError && visibleResults.length === 0 && (
            <div className="px-3 py-4 text-center text-xs text-muted-foreground">
              No matches. Press Enter to add it as a task.
            </div>
          )}

          {!isCapture && searchError && (
            <div className="px-3 py-4 text-center text-xs text-muted-foreground">
              Search is unavailable right now.
            </div>
          )}
        </div>

        {/* Footer hints */}
        <div className="flex shrink-0 items-center justify-between gap-3 border-t border-white/[0.08] px-4 py-2.5 text-2xs text-muted-foreground">
          <span className="truncate">
            {isCapture ? "Enter to add task · Esc to close" : "Enter to add task · ↑↓ browse · Esc to close"}
          </span>
          <span className="hidden shrink-0 items-center gap-1 sm:flex">
            <kbd className="rounded border border-white/15 bg-white/5 px-1.5 py-0.5 font-sans">Tab</kbd>
            {isCapture ? "search" : "quick add"}
          </span>
        </div>
      </div>
    </ModalShell>
  );
}
