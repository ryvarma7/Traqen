"use client";

import * as React from "react";
import dynamic from "next/dynamic";
import { Skeleton } from "@/components/shared/skeleton";
import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowUpDown,
  BellRing,
  Briefcase,
  Check,
  ChevronDown,
  Copy,
  ExternalLink,
  ListChecks,
  Pencil,
  Plus,
  StickyNote,
  Trophy,
} from "lucide-react";
import { toast } from "sonner";
import { GhostBadge } from "@/components/applications/ghost-badge";
import { CountdownPill } from "@/components/shared/countdown-pill";
import { FormSheet } from "@/components/shared/form-sheet";
import { FabPlus } from "@/components/shared/fab-plus";
import { useMotionPreferences } from "@/components/shared/motion-provider";
import { NotesInline } from "@/components/shared/notes-inline";
import { PriorityPill } from "@/components/shared/priority-pill";
import { StatusPill } from "@/components/shared/status-pill";
import { Select } from "@/components/ui/select";
import {
  saveHackathonChecklist,
  saveHackathonNotes,
  saveJobApplicationNotes,
} from "@/lib/actions/applications";
import {
  buildFollowUpSuggestion,
  daysSinceApplied,
  interviewSummary,
  isStaleApplication,
  isStaleHackathon,
} from "@/lib/application-health";
import { useCreateShortcut, usePendingCreate } from "@/lib/create-bus";
import { daysUntil, todayISO } from "@/lib/dates";
import { HACKATHON_CHECKLIST, checklistProgress } from "@/lib/submission-checklist";
import { DEFAULT_OPTIONS, optionsForField } from "@/lib/defaults";
import { haptics } from "@/lib/haptics";
import { useIsMobile } from "@/lib/hooks";
import { blurIn, blurInTransition } from "@/lib/motion";
import { priorityRank } from "@/lib/priority";
import { cn, safeHttpUrl } from "@/lib/utils";
import type { DropdownOption, Hackathon, JobApplication } from "@/lib/types";

type Tab = "jobs" | "hackathons";
type SortKey = "name" | "status" | "priority" | "deadline";

const JobForm = dynamic(
  () => import("@/components/applications/job-form").then((mod) => mod.JobForm),
  {
    loading: () => (
      <div role="status" aria-label="Loading form" className="space-y-4 py-2">
        <div className="space-y-1.5">
          <Skeleton className="h-3 w-16" />
          <Skeleton className="h-10 w-full rounded-field" />
        </div>
        <div className="space-y-1.5">
          <Skeleton className="h-3 w-20" />
          <Skeleton className="h-10 w-full rounded-field" />
        </div>
        <div className="space-y-1.5">
          <Skeleton className="h-3 w-14" />
          <Skeleton className="h-20 w-full rounded-field" />
        </div>
        <Skeleton className="h-10 w-28 rounded-field" />
      </div>
    ),
  }
);

const HackathonForm = dynamic(
  () => import("@/components/applications/hackathon-form").then((mod) => mod.HackathonForm),
  {
    loading: () => (
      <div role="status" aria-label="Loading form" className="space-y-4 py-2">
        <div className="space-y-1.5">
          <Skeleton className="h-3 w-16" />
          <Skeleton className="h-10 w-full rounded-field" />
        </div>
        <div className="space-y-1.5">
          <Skeleton className="h-3 w-20" />
          <Skeleton className="h-10 w-full rounded-field" />
        </div>
        <div className="space-y-1.5">
          <Skeleton className="h-3 w-14" />
          <Skeleton className="h-20 w-full rounded-field" />
        </div>
        <Skeleton className="h-10 w-28 rounded-field" />
      </div>
    ),
  }
);

export function ApplicationsView({
  jobs,
  hackathons,
  dropdownOptions,
}: {
  jobs: JobApplication[];
  hackathons: Hackathon[];
  dropdownOptions: DropdownOption[];
}) {
  const isMobile = useIsMobile();
  const reduceMotion = useMotionPreferences();
  const detailsId = React.useId();
  const [tab, setTab] = React.useState<Tab>("jobs");
  const [statusFilter, setStatusFilter] = React.useState("All");
  const [followUpOnly, setFollowUpOnly] = React.useState(false);
  const [sortKey, setSortKey] = React.useState<SortKey>("deadline");
  const [sortAsc, setSortAsc] = React.useState(true);
  const [sheet, setSheet] = React.useState<{ open: boolean; editing: string | null }>({
    open: false,
    editing: null,
  });
  const [expandedId, setExpandedId] = React.useState<string | null>(null);
  // One "today" per mount so stale flags do not flip mid-render.
  const [today] = React.useState(() => todayISO());
  const [checklistDraft, setChecklistDraft] = React.useState<
    Record<string, Record<string, boolean>>
  >({});

  const section = tab === "jobs" ? "jobs" : "hackathons";
  const customOptions = React.useMemo(() => {
    // User-added ("+ Add new") values grouped per field…
    const userValues: Record<string, string[]> = {};
    for (const option of dropdownOptions) {
      if (option.section !== section) continue;
      (userValues[option.field_name] ??= []).push(option.value);
    }
    // …then merged onto the built-in defaults (defaults first, deduped).
    const map: Record<string, string[]> = {};
    const fields = DEFAULT_OPTIONS[section] ?? {};
    for (const fieldName of Object.keys(fields)) {
      map[fieldName] = optionsForField(section, fieldName, userValues[fieldName] ?? []);
    }
    // Keep any user-added fields that have no defaults.
    for (const [fieldName, values] of Object.entries(userValues)) {
      map[fieldName] ??= values;
    }
    return map;
  }, [dropdownOptions, section]);

  const statuses = React.useMemo(
    () =>
      tab === "jobs"
        ? Array.from(new Set(jobs.map((j) => j.status)))
        : Array.from(new Set(hackathons.map((h) => h.status))),
    [tab, jobs, hackathons]
  );

  const isRowStale = React.useCallback(
    (row: JobApplication | Hackathon) =>
      "company" in row
        ? isStaleApplication(row, today)
        : isStaleHackathon(row, today),
    [today]
  );

  const staleCount = React.useMemo(
    () =>
      (tab === "jobs" ? jobs : hackathons).filter((r) =>
        isRowStale(r as JobApplication | Hackathon)
      ).length,
    [tab, jobs, hackathons, isRowStale]
  );

  const rows = React.useMemo(() => {
    const name = (r: JobApplication | Hackathon) =>
      "company" in r ? r.company : r.hackathon_name;

    let list: (JobApplication | Hackathon)[] =
      tab === "jobs" ? [...jobs] : [...hackathons];
    if (statusFilter !== "All") list = list.filter((r) => r.status === statusFilter);
    if (followUpOnly) list = list.filter((r) => isRowStale(r));

    list.sort((a, b) => {
      let cmp = 0;
      if (sortKey === "name") cmp = name(a).localeCompare(name(b));
      else if (sortKey === "status") cmp = a.status.localeCompare(b.status);
      else if (sortKey === "priority")
        cmp = priorityRank(a.priority) - priorityRank(b.priority);
      else {
        const da = a.deadline ? daysUntil(a.deadline) : Infinity;
        const db = b.deadline ? daysUntil(b.deadline) : Infinity;
        cmp = da - db;
      }
      return sortAsc ? cmp : -cmp;
    });
    return list;
  }, [tab, jobs, hackathons, statusFilter, followUpOnly, sortKey, sortAsc, isRowStale]);

  const editingJob = jobs.find((j) => j.id === sheet.editing) ?? null;
  const editingHackathon = hackathons.find((h) => h.id === sheet.editing) ?? null;

  const toggleSort = (key: SortKey) => {
    haptics.selection();
    if (sortKey === key) setSortAsc((v) => !v);
    else {
      setSortKey(key);
      setSortAsc(true);
    }
  };

  const closeSheet = () => {
    setSheet({ open: false, editing: null });
    setExpandedId(null);
  };

  // The mobile tab bar's "+" and the hub's quick-action pill both land here.
  useCreateShortcut(() => setSheet({ open: true, editing: null }));
  usePendingCreate(() => setSheet({ open: true, editing: null }));

  /** Notes-only save routed to the right table for this row. */
  const saveNotesFor =
    (row: JobApplication | Hackathon) =>
    (notes: string): Promise<{ error?: string }> =>
      "company" in row
        ? saveJobApplicationNotes(row.id, notes)
        : saveHackathonNotes(row.id, notes);

  /** Toggle one checklist item for a hackathon, optimistically and persisted. */
  const toggleChecklistItem = (row: Hackathon, key: string) => {
    haptics.selection();
    const current = checklistDraft[row.id] ?? row.submission_checklist ?? {};
    const next = { ...current, [key]: !current[key] };
    setChecklistDraft((prev) => ({ ...prev, [row.id]: next }));
    void saveHackathonChecklist(row.id, next).then((result) => {
      if (result?.error) {
        toast.error(result.error);
        setChecklistDraft((prev) => ({ ...prev, [row.id]: current }));
      }
    });
  };

  const copyFollowUp = async (row: JobApplication | Hackathon) => {
    haptics.tap();
    const message =
      "company" in row
        ? buildFollowUpSuggestion("job", row.company, row.role_type)
        : buildFollowUpSuggestion("hackathon", row.hackathon_name);
    try {
      await navigator.clipboard.writeText(message);
      toast.success("Follow-up message copied");
    } catch {
      toast.error("Couldn't copy the message. Please copy it manually.");
    }
  };

  const EmptyIcon = tab === "jobs" ? Briefcase : Trophy;
  const noun = tab === "jobs" ? "job application" : "hackathon";
  const tabs = ["jobs", "hackathons"] as const;

  return (
    <div className="relative pb-24 md:pb-28">
      <div className="mb-5 flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <div className="relative inline-flex w-full rounded-field border border-border bg-muted/60 p-1 md:w-fit">
          <motion.div
            layout={reduceMotion ? false : "position"}
            layoutDependency={tab}
            transition={{ type: "spring", stiffness: 420, damping: 30 }}
            className={cn(
              "absolute inset-y-1 rounded-[7px] border border-white/10 bg-white/[0.06] shadow-[0_0_0_1px_rgba(255,255,255,0.02)]",
              tab === "jobs" ? "left-1 w-[calc(50%-4px)]" : "left-[calc(50%+3px)] w-[calc(50%-4px)]"
            )}
          />

          {tabs.map((t) => {
            const isActive = tab === t;
            return (
              <button
                key={t}
                type="button"
                onClick={() => {
                  haptics.selection();
                  setTab(t);
                  setStatusFilter("All");
                }}
                className={cn(
                  "relative z-10 min-h-11 flex-1 rounded-[7px] px-4 py-2 text-sm font-medium capitalize transition-colors lg:min-h-0 lg:flex-none lg:min-w-[120px] lg:py-1.5",
                  isActive ? "text-foreground" : "text-muted-foreground hover:text-foreground"
                )}
              >
                {t}
              </button>
            );
          })}
        </div>

        <div className="flex w-full flex-col gap-2 sm:flex-row sm:items-center md:w-auto">
          <button
            type="button"
            aria-pressed={followUpOnly}
            onClick={() => {
              haptics.selection();
              setFollowUpOnly((v) => !v);
            }}
            className={cn(
              "inline-flex min-h-11 items-center justify-center gap-1.5 rounded-field border px-3 text-sm font-medium transition-colors lg:min-h-0 lg:py-1.5",
              followUpOnly
                ? "border-warning-border/70 bg-warning-soft/80 text-warning"
                : "border-border bg-muted/60 text-muted-foreground hover:text-foreground"
            )}
          >
            <BellRing className="h-3.5 w-3.5" />
            Needs follow-up
            {staleCount > 0 && (
              <span
                className={cn(
                  "inline-flex min-w-5 items-center justify-center rounded-full px-1.5 py-0.5 font-mono text-2xs tabular-nums",
                  followUpOnly
                    ? "bg-warning/20 text-warning"
                    : "bg-white/[0.06] text-muted-foreground"
                )}
              >
                {staleCount}
              </span>
            )}
          </button>
          <div className="w-full sm:w-44">
            <Select
              value={statusFilter}
              onChange={(e) => {
                haptics.selection();
                setStatusFilter(e.target.value);
              }}
              aria-label="Filter by status"
            >
              <option value="All">All statuses</option>
              {statuses.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </Select>
          </div>
        </div>
      </div>

      {rows.length === 0 ? (
        <EmptyState
          Icon={EmptyIcon}
          message={
            followUpOnly && staleCount === 0
              ? `Nothing needs a follow-up right now.`
              : followUpOnly
                ? `No stale ${noun}s with the current filter.`
                : statusFilter === "All"
                  ? `No ${noun}s yet. Add your first one.`
                  : `Nothing with status "${statusFilter}".`
          }
          onAdd={() => setSheet({ open: true, editing: null })}
        />
      ) : !isMobile ? (
        /* Desktop table — only the active responsive tree is mounted. */
        <div className="hidden overflow-hidden rounded-card glass-section md:block">
          <div className="overflow-x-auto">
            <table
              key={tab}
              className="w-full min-w-[720px] border-separate border-spacing-0"
            >
              <thead className="border-b border-border bg-muted/60">
                <tr>
                  <SortableHeader label={tab === "jobs" ? "Company" : "Hackathon"} active={sortKey === "name"} onClick={() => toggleSort("name")} />
                  <SortableHeader label="Status" active={sortKey === "status"} onClick={() => toggleSort("status")} />
                  <SortableHeader label="Priority" active={sortKey === "priority"} onClick={() => toggleSort("priority")} />
                  <SortableHeader label="Deadline" active={sortKey === "deadline"} onClick={() => toggleSort("deadline")} />
                  <th className="px-3.5 py-2.5 text-left text-2xs font-medium uppercase tracking-wide text-muted-foreground">Follow-up</th>
                  <th className="w-20" />
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => {
                  const isJob = "company" in row;
                  const expanded = expandedId === row.id;
                  const name = isJob ? row.company : row.hackathon_name;
                  const stale = isRowStale(row);
                  const staleDays = stale ? daysSinceApplied(row, today) : null;
                  const subtitleBits = isJob
                    ? [row.role_type, row.location_mode, row.source]
                    : [row.organizing_company, row.mode, row.type];
                  const subtitle = subtitleBits.filter(Boolean).join(" · ");
                  return (
                    <React.Fragment key={row.id}>
                      <motion.tr
                        layout={reduceMotion ? false : "position"}
                        layoutDependency={rows}
                        className="group cursor-pointer transition-colors"
                        onClick={() => {
                          haptics.selection();
                          setExpandedId(expanded ? null : row.id);
                        }}
                      >
                        <td className="border-b border-border px-3.5 py-3 text-sm font-medium text-foreground group-hover:bg-muted/50">
                          <span className="flex flex-wrap items-center gap-2">
                            <span>{name}</span>
                            {stale && <GhostBadge days={staleDays} />}
                          </span>
                          {subtitle && (
                            <span className="mt-0.5 block text-xs font-normal text-muted-foreground">
                              {subtitle}
                            </span>
                          )}
                        </td>
                        <td className="border-b border-border px-3.5 py-3 group-hover:bg-muted/50">
                          <StatusPill status={row.status} />
                        </td>
                        <td className="border-b border-border px-3.5 py-3 group-hover:bg-muted/50">
                          <PriorityPill priority={row.priority} />
                        </td>
                        <td className="border-b border-border px-3.5 py-3 group-hover:bg-muted/50">
                          {row.deadline ? (
                            <CountdownPill date={row.deadline} />
                          ) : (
                            <span className="text-xs text-muted-foreground">—</span>
                          )}
                        </td>
                        <td className="border-b border-border px-3.5 py-3 group-hover:bg-muted/50">
                          {row.follow_up_date ? (
                            <CountdownPill date={row.follow_up_date} />
                          ) : (
                            <span className="text-xs text-muted-foreground">—</span>
                          )}
                        </td>
                        <td className="border-b border-border px-2.5 py-3 text-right group-hover:bg-muted/50">
                          <div className="flex items-center justify-end gap-0.5">
                            <button
                              type="button"
                              aria-label="Edit"
                              className="glass-btn-base glass-btn-ghost flex h-11 w-11 items-center justify-center rounded-field text-muted-foreground opacity-0 transition-all hover:text-foreground group-hover:opacity-100 lg:h-7 lg:w-7"
                              onClick={(e) => {
                                e.stopPropagation();
                                haptics.tap();
                                setSheet({ open: true, editing: row.id });
                              }}
                            >
                              <Pencil className="h-3.5 w-3.5" />
                            </button>
                            <ChevronDown
                              className={cn(
                                "h-4 w-4 text-muted-foreground transition-transform",
                                expanded && "rotate-180"
                              )}
                            />
                          </div>
                        </td>
                      </motion.tr>
                      {expanded && (
                        <tr>
                          <td colSpan={6} className="border-b border-border bg-muted/40 px-4 py-4 align-top">
                            <motion.div
                              {...blurIn}
                              initial={reduceMotion ? false : blurIn.initial}
                              transition={reduceMotion ? { duration: 0 } : blurInTransition}
                              className="grid gap-6 md:grid-cols-2"
                            >
                              <div>
                                <DetailGrid
                                  row={row}
                                  checklist={isJob ? undefined : checklistDraft[row.id] ?? row.submission_checklist ?? {}}
                                  onToggleChecklist={
                                    isJob
                                      ? undefined
                                      : (key) => toggleChecklistItem(row, key)
                                  }
                                />
                                <div className="mt-4 flex flex-wrap items-center gap-2">
                                  <motion.button
                                    whileTap={{ scale: 0.97 }}
                                    type="button"
                                    className="glass-btn-base glass-btn-outline h-11 gap-2 rounded-field px-3.5 text-sm font-medium text-foreground lg:h-9"
                                    onClick={() => {
                                      haptics.tap();
                                      setSheet({ open: true, editing: row.id });
                                    }}
                                  >
                                    <Pencil className="h-3.5 w-3.5" /> Edit full details
                                  </motion.button>
                                  {stale && (
                                    <motion.button
                                      whileTap={{ scale: 0.97 }}
                                      type="button"
                                      className="glass-btn-base glass-btn-outline h-11 gap-2 rounded-field px-3.5 text-sm font-medium text-foreground lg:h-9"
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        void copyFollowUp(row);
                                      }}
                                    >
                                      <Copy className="h-3.5 w-3.5" /> Copy follow-up message
                                    </motion.button>
                                  )}
                                </div>
                              </div>
                              <NotesSection notes={row.notes} onSave={saveNotesFor(row)} />
                            </motion.div>
                          </td>
                        </tr>
                      )}
                    </React.Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        /* Mobile card stack */
        <div
          key={`${tab}-cards`}
          className="space-y-2.5 md:hidden"
        >
          {rows.map((row) => {
            const isJob = "company" in row;
            const expanded = expandedId === row.id;
            const name = isJob ? row.company : row.hackathon_name;
            const stale = isRowStale(row);
            const staleDays = stale ? daysSinceApplied(row, today) : null;
            const panelId = `${detailsId}-${tab}-${row.id}`;
            return (
              <motion.div
                key={row.id}
                layout={reduceMotion ? false : "position"}
                layoutDependency={rows}
                className="rounded-card glass-tile glass-tile-hover overflow-hidden"
              >
                <button
                  type="button"
                  aria-expanded={expanded}
                  aria-controls={panelId}
                  className="flex min-h-11 w-full items-center gap-3 px-4 py-3 text-left"
                  onClick={() => {
                    haptics.selection();
                    setExpandedId(expanded ? null : row.id);
                  }}
                >
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium text-foreground">{name}</p>
                    <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                      <StatusPill status={row.status} />
                      <PriorityPill priority={row.priority} />
                      {row.deadline && <CountdownPill date={row.deadline} />}
                      {stale && <GhostBadge days={staleDays} />}
                    </div>
                  </div>
                  <ChevronDown
                    className={cn(
                      "h-4 w-4 shrink-0 text-muted-foreground transition-transform",
                      expanded && "rotate-180"
                    )}
                  />
                </button>
                <div id={panelId} aria-hidden={!expanded} inert={!expanded}>
                  <AnimatePresence initial={false}>
                    {expanded && (
                      <motion.div
                        key={panelId}
                        {...blurIn}
                        initial={reduceMotion ? false : blurIn.initial}
                        exit={reduceMotion ? undefined : blurIn.exit}
                        transition={reduceMotion ? { duration: 0 } : blurInTransition}
                        className="overflow-hidden"
                      >
                        <div className="border-t border-border bg-muted/40 px-4 py-4 space-y-4">
                          <DetailGrid
                            row={row}
                            checklist={isJob ? undefined : checklistDraft[row.id] ?? row.submission_checklist ?? {}}
                            onToggleChecklist={
                              isJob
                                ? undefined
                                : (key) => toggleChecklistItem(row, key)
                            }
                          />
                          <NotesSection notes={row.notes} onSave={saveNotesFor(row)} />
                          {stale && (
                            <motion.button
                              whileTap={{ scale: 0.97 }}
                              type="button"
                              className="glass-btn-base glass-btn-outline flex min-h-11 w-full items-center justify-center gap-2 rounded-field text-sm font-medium text-foreground"
                              onClick={(e) => {
                                e.stopPropagation();
                                void copyFollowUp(row);
                              }}
                            >
                              <Copy className="h-4 w-4" /> Copy follow-up message
                            </motion.button>
                          )}
                          <motion.button
                            whileTap={{ scale: 0.97 }}
                            type="button"
                            className="glass-btn-base glass-btn-outline flex min-h-11 w-full items-center justify-center gap-2 rounded-field text-sm font-medium text-foreground"
                            onClick={() => {
                              haptics.tap();
                              setSheet({ open: true, editing: row.id });
                            }}
                          >
                            <Pencil className="h-4 w-4" /> Edit
                          </motion.button>
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
              </motion.div>
            );
          })}
        </div>
      )}

      {/* Floating add button */}
      <FabPlus
        label={`Add ${noun}`}
        onClick={() => {
          haptics.impact();
          setSheet({ open: true, editing: null });
        }}
      />

      <FormSheet
        open={sheet.open}
        onClose={closeSheet}
        title={
          sheet.editing
            ? `Edit ${noun}`
            : `Add ${noun}`
        }
      >
        {/* FormSheet gates mounting and retains the form throughout its exit. */}
        {tab === "jobs" ? (
          <JobForm
            item={editingJob}
            customOptions={customOptions}
            onClose={closeSheet}
          />
        ) : (
          <HackathonForm
            item={editingHackathon}
            customOptions={customOptions}
            onClose={closeSheet}
          />
        )}
      </FormSheet>
    </div>
  );
}

function SortableHeader({
  label,
  active,
  onClick,
}: {
  label: string;
  active: boolean;
  onClick: () => void;
}) {
  return (
    <th className="px-3.5 py-2.5 text-left text-2xs font-medium uppercase tracking-wide text-muted-foreground">
      <button
        type="button"
        onClick={onClick}
        className={cn(
          "inline-flex min-h-11 items-center gap-1 transition-colors hover:text-foreground lg:min-h-0",
          active && "text-foreground font-semibold"
        )}
      >
        {label}
        <ArrowUpDown className="h-3 w-3" />
      </button>
    </th>
  );
}

/** Notes section with styled header — used inside expanded rows. */
function NotesSection({
  notes,
  onSave,
}: {
  notes: string | null;
  onSave: (notes: string) => Promise<{ error?: string }>;
}) {
  return (
    <div>
      <div className="mb-2 flex items-center gap-2">
        <StickyNote className="h-3.5 w-3.5 text-accent" />
        <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
          Notes
        </h3>
      </div>
      <NotesInline notes={notes} onSave={onSave} />
    </div>
  );
}

/** Shared detail fields for the mobile cards and the desktop expanded row. */
function DetailGrid({
  row,
  checklist,
  onToggleChecklist,
}: {
  row: JobApplication | Hackathon;
  checklist?: Record<string, boolean>;
  onToggleChecklist?: (key: string) => void;
}) {
  const entries: [string, string][] = [];
  const push = (label: string, value: string | null | undefined) => {
    if (value) entries.push([label, value]);
  };

  if ("company" in row) {
    // Job application fields
    push("Role type",  row.role_type);
    push("Stage",      row.stage_detail);
    push("Location",   row.location_mode);
    push("Source",     row.source);
    push("Contact",    row.contact_person);
    push("Applied",    row.applied_date);
    push("Follow-up",  row.follow_up_date);
    push("Start",      row.start_date);
    push("End",        row.end_date);
    push("Resume ver.", row.resume_version);
  } else {
    // Hackathon fields — comprehensive
    push("Organizer",    row.organizing_company);
    push("Type",         row.type);
    push("Purpose",      row.purpose);
    push("Theme/Track",  row.theme_track);
    push("Track detail", row.track_details);
    push("Mode",         row.mode);
    push("Team size",    row.team_size ? String(row.team_size) : null);
    push("Team members", row.team_members);
    push("Status",       row.status);
    push("Round",        row.round_detail);
    push("Result",       row.result_rank);
    push("Source",       row.source);
    push("Applied",      row.applied_date);
    push("Follow-up",    row.follow_up_date);
    push("Start",        row.start_date);
    push("End",          row.end_date);
  }

  // Re-validate values at the render boundary as defense in depth for legacy
  // rows or writes made outside the form/server action.
  const link = safeHttpUrl(row.application_link);
  const projectLink = !("company" in row) ? safeHttpUrl(row.project_link) : null;

  const job = "company" in row ? row : null;
  const hackathon = !("company" in row) ? row : null;
  const interviews = job?.interviews ?? [];
  const description = job?.job_description?.trim() ?? "";
  const interviewStats = job ? interviewSummary(job) : null;
  const progress = hackathon ? checklistProgress(checklist ?? hackathon.submission_checklist) : null;
  const activeChecklist = checklist ?? hackathon?.submission_checklist ?? {};

  const hasAnything =
    entries.length > 0 ||
    Boolean(link) ||
    Boolean(projectLink) ||
    Boolean(description) ||
    interviews.length > 0 ||
    Boolean(hackathon);

  if (!hasAnything)
    return <p className="text-xs text-muted-foreground">No extra details.</p>;

  return (
    <div className="space-y-4">
      {(entries.length > 0 || link || projectLink) && (
        <dl className="grid gap-x-8 gap-y-1.5 sm:grid-cols-2">
          {entries.map(([label, value]) => (
            <div key={label} className="flex gap-2 text-xs">
              <dt className="w-24 shrink-0 text-muted-foreground">{label}</dt>
              <dd className="min-w-0 flex-1 break-words font-medium text-foreground">{value}</dd>
            </div>
          ))}
          {link && (
            <div className="flex gap-2 text-xs">
              <dt className="w-24 shrink-0 text-muted-foreground">App link</dt>
              <dd className="min-w-0 flex-1">
                <a
                  href={link}
                  target="_blank"
                  rel="noreferrer"
                  onClick={(e) => e.stopPropagation()}
                  className="inline-flex max-w-full items-center gap-1 text-accent underline-offset-2 hover:underline"
                >
                  <ExternalLink className="h-3 w-3 shrink-0" />
                  <span className="truncate">{link.replace(/^https?:\/\//, "")}</span>
                </a>
              </dd>
            </div>
          )}
          {projectLink && (
            <div className="flex gap-2 text-xs">
              <dt className="w-24 shrink-0 text-muted-foreground">Project</dt>
              <dd className="min-w-0 flex-1">
                <a
                  href={projectLink}
                  target="_blank"
                  rel="noreferrer"
                  onClick={(e) => e.stopPropagation()}
                  className="inline-flex max-w-full items-center gap-1 text-accent underline-offset-2 hover:underline"
                >
                  <ExternalLink className="h-3 w-3 shrink-0" />
                  <span className="truncate">{projectLink.replace(/^https?:\/\//, "")}</span>
                </a>
              </dd>
            </div>
          )}
        </dl>
      )}

      {description && (
        <div>
          <h3 className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            Job description
          </h3>
          <p className="whitespace-pre-line break-words text-xs leading-relaxed text-foreground line-clamp-6">
            {description}
          </p>
        </div>
      )}

      {interviews.length > 0 && (
        <div>
          <div className="mb-1.5 flex flex-wrap items-center gap-2">
            <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              Interview rounds
            </h3>
            {interviewStats && (
              <span className="font-mono text-2xs tabular-nums text-muted-foreground">
                {interviewStats.count} logged
                {interviewStats.lastOutcome ? ` · last: ${interviewStats.lastOutcome}` : ""}
              </span>
            )}
          </div>
          <ul className="space-y-2">
            {interviews.map((round) => (
              <li
                key={round.id}
                className="rounded-field border border-border bg-surface px-3 py-2 text-xs"
              >
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-medium text-foreground">{round.round || "Round"}</span>
                  {round.date && (
                    <span className="font-mono text-2xs tabular-nums text-muted-foreground">
                      {round.date}
                    </span>
                  )}
                  {round.outcome && (
                    <span className="ml-auto rounded-full border border-white/15 bg-white/5 px-2 py-0.5 text-2xs text-muted-foreground">
                      {round.outcome}
                    </span>
                  )}
                </div>
                {round.questions && (
                  <p className="mt-1 break-words text-muted-foreground">
                    <span className="text-foreground">Questions:</span> {round.questions}
                  </p>
                )}
                {round.notes && (
                  <p className="mt-1 break-words text-muted-foreground">
                    <span className="text-foreground">Notes:</span> {round.notes}
                  </p>
                )}
              </li>
            ))}
          </ul>
        </div>
      )}

      {hackathon && progress && (
        <div>
          <div className="mb-1.5 flex flex-wrap items-center gap-2">
            <ListChecks className="h-3.5 w-3.5 text-accent" />
            <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              Submission checklist
            </h3>
            <span className="font-mono text-2xs tabular-nums text-muted-foreground">
              {progress.done}/{progress.total} · {progress.percent}%
            </span>
          </div>
          <div className="mb-2 h-1.5 w-full overflow-hidden rounded-full bg-white/[0.06]">
            <div
              className="h-full rounded-full bg-accent transition-[width] duration-300 ease-out"
              style={{ width: `${progress.percent}%` }}
            />
          </div>
          <ul className="space-y-1">
            {HACKATHON_CHECKLIST.map((item) => {
              const checked = activeChecklist[item.key] === true;
              return (
                <li key={item.key}>
                  <button
                    type="button"
                    role="checkbox"
                    aria-checked={checked}
                    aria-label={item.label}
                    onClick={(e) => {
                      e.stopPropagation();
                      onToggleChecklist?.(item.key);
                    }}
                    className="flex min-h-11 w-full items-start gap-2 rounded-field px-1 py-1.5 text-left text-xs transition-colors hover:bg-white/[0.04] lg:min-h-0"
                  >
                    <span
                      className={cn(
                        "mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded border",
                        checked
                          ? "border-accent bg-accent text-accent-foreground"
                          : "border-white/20 bg-white/[0.03]"
                      )}
                    >
                      {checked && <Check className="h-3 w-3" />}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span
                        className={cn(
                          "block font-medium",
                          checked ? "text-muted-foreground line-through" : "text-foreground"
                        )}
                      >
                        {item.label}
                      </span>
                      {item.description && (
                        <span className="mt-0.5 block text-2xs text-muted-foreground">
                          {item.description}
                        </span>
                      )}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </div>
  );
}

function EmptyState({
  Icon,
  message,
  onAdd,
}: {
  Icon: React.ComponentType<{ className?: string }>;
  message: string;
  onAdd: () => void;
}) {
  return (
    <div className="flex flex-col items-center rounded-card glass-section border-dashed px-6 py-14 text-center">
      <span className="flex h-11 w-11 items-center justify-center rounded-field border border-border bg-surface">
        <Icon className="h-5 w-5 text-muted-foreground" />
      </span>
      <p className="mt-4 text-sm text-muted-foreground">{message}</p>
      <motion.button
        whileTap={{ scale: 0.97 }}
        type="button"
        onClick={onAdd}
        className="glass-btn-base glass-btn-primary mt-4 h-10 gap-2 rounded-field px-4 text-sm"
      >
        <Plus className="h-4 w-4" /> Add one
      </motion.button>
    </div>
  );
}
