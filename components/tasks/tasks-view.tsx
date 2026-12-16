"use client";

import * as React from "react";
import dynamic from "next/dynamic";
import { Skeleton } from "@/components/shared/skeleton";
import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowDownNarrowWide,
  ArrowUpNarrowWide,
  ChevronDown,
  Link2,
  Pencil,
  Plus,
  StickyNote,
} from "lucide-react";
import { toast } from "sonner";
import { FormSheet } from "@/components/shared/form-sheet";
import { FabPlus } from "@/components/shared/fab-plus";
import { CountdownPill } from "@/components/shared/countdown-pill";
import { useMotionPreferences } from "@/components/shared/motion-provider";
import { PriorityPill } from "@/components/shared/priority-pill";
import { setTaskStatus } from "@/lib/actions/tasks";
import { useCreateShortcut, usePendingCreate } from "@/lib/create-bus";
import { daysUntil } from "@/lib/dates";
import { haptics } from "@/lib/haptics";
import { useIsMobile } from "@/lib/hooks";
import { blurIn, blurInTransition, itemVariants, listVariants } from "@/lib/motion";
import { priorityRank } from "@/lib/priority";
import { TASK_STATUSES, type Task } from "@/lib/types";
import { cn } from "@/lib/utils";

type SortKey = "priority" | "due" | "title";

const SORT_OPTIONS: { key: SortKey; label: string }[] = [
  { key: "priority", label: "Priority" },
  { key: "due", label: "Due" },
  { key: "title", label: "A–Z" },
];

const TaskForm = dynamic(
  () => import("@/components/tasks/task-form").then((mod) => mod.TaskForm),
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

export function TasksView({
  tasks,
}: {
  tasks: Task[];
}) {
  const isMobile = useIsMobile();
  const reduceMotion = useMotionPreferences();
  const accordionId = React.useId();
  const [sheet, setSheet] = React.useState<{
    open: boolean;
    editing: string | null;
    preset: Task["status"];
  }>({
    open: false,
    editing: null,
    preset: "To do",
  });
  const [openSection, setOpenSection] = React.useState<string | null>("To do");
  const [sortKey, setSortKey] = React.useState<SortKey>("priority");
  // Ascending = High first, soonest first, A–Z — the useful default for all three.
  const [sortAsc, setSortAsc] = React.useState(true);

  // Tasks stay in their status columns — sorting only reorders within one.
  const groups = React.useMemo(() => {
    const map = new Map<string, Task[]>();
    for (const status of TASK_STATUSES) map.set(status, []);
    for (const task of tasks) map.get(task.status)?.push(task);

    for (const list of map.values()) {
      list.sort((a, b) => {
        let cmp = 0;
        if (sortKey === "priority")
          cmp = priorityRank(a.priority) - priorityRank(b.priority);
        else if (sortKey === "due") {
          const da = a.due_date ? daysUntil(a.due_date) : Infinity;
          const db = b.due_date ? daysUntil(b.due_date) : Infinity;
          cmp = da - db;
        } else cmp = a.title.localeCompare(b.title);
        if (cmp === 0) cmp = a.title.localeCompare(b.title);
        return sortAsc ? cmp : -cmp;
      });
    }
    return map;
  }, [tasks, sortKey, sortAsc]);

  const toggleSort = (key: SortKey) => {
    haptics.selection();
    if (sortKey === key) setSortAsc((v) => !v);
    else {
      setSortKey(key);
      setSortAsc(true);
    }
  };

  const linkLabel = (task: Task) => task.related_name ?? null;

  const editing = tasks.find((t) => t.id === sheet.editing) ?? null;

  const closeSheet = () =>
    setSheet({ open: false, editing: null, preset: "To do" });

  // The mobile tab bar's "+" and the hub's quick-action pill both land here.
  useCreateShortcut(() =>
    setSheet({ open: true, editing: null, preset: "To do" })
  );
  usePendingCreate(() =>
    setSheet({ open: true, editing: null, preset: "To do" })
  );

  const moveTask = async (task: Task, status: Task["status"]) => {
    const result = await setTaskStatus(task.id, status);
    if (result.error) {
      haptics.error();
      toast.error(result.error);
    } else {
      haptics.success();
    }
  };

  const empty = tasks.length === 0;

  return (
    <div className="relative pb-24 md:pb-28">
      {empty ? (
        <div className="flex flex-col items-center rounded-card glass-section border-dashed px-6 py-14 text-center">
          <p className="text-sm text-muted-foreground">
            No tasks yet. Add your first one.
          </p>
          <motion.button
            whileTap={{ scale: 0.97 }}
            type="button"
            onClick={() => setSheet({ open: true, editing: null, preset: "To do" })}
            className="mt-4 glass-btn-base glass-btn-primary h-10 gap-2 rounded-field px-4 text-sm"
          >
            <Plus className="h-4 w-4" /> Add task
          </motion.button>
        </div>
      ) : (
        <>
          {/* Sort control — the kanban has no table headers to click. */}
          <div className="mb-3 flex items-center justify-end gap-2">
            <span className="text-2xs font-medium uppercase tracking-wide text-muted-foreground">
              Sort
            </span>
            <div className="relative inline-flex rounded-field border border-border bg-muted/60 p-1">
              {SORT_OPTIONS.map((o) => (
                <button
                  key={o.key}
                  type="button"
                  onClick={() => toggleSort(o.key)}
                  className={cn(
                    "relative z-10 rounded-[7px] px-3 py-1.5 text-xs font-medium transition-colors",
                    sortKey === o.key
                      ? "border border-white/10 bg-white/[0.06] text-foreground"
                      : "border border-transparent text-muted-foreground hover:text-foreground"
                  )}
                >
                  {o.label}
                </button>
              ))}
            </div>
            <motion.button
              whileTap={{ scale: 0.97 }}
              type="button"
              aria-label={sortAsc ? "Sort descending" : "Sort ascending"}
              onClick={() => {
                haptics.selection();
                setSortAsc((v) => !v);
              }}
              className="glass-btn-base glass-btn-outline flex h-9 w-9 items-center justify-center rounded-field text-muted-foreground hover:text-foreground"
            >
              {sortAsc ? (
                <ArrowUpNarrowWide className="h-4 w-4" />
              ) : (
                <ArrowDownNarrowWide className="h-4 w-4" />
              )}
            </motion.button>
          </div>

          {!isMobile ? (
            /* Desktop: Kanban columns */
            <div className="hidden gap-4 md:grid md:grid-cols-3">
              {TASK_STATUSES.map((status) => {
                const group = groups.get(status) ?? [];
                return (
                  <section key={status} className="flex flex-col">
                    <div className="mb-2 flex items-center justify-between px-1">
                      <h2 className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                        {status}
                      </h2>
                      <span className="flex h-5 items-center rounded-full border border-border bg-surface px-2 font-mono text-2xs font-semibold tabular-nums text-foreground/80">
                        {group.length}
                      </span>
                    </div>
                    <motion.div
                      variants={listVariants}
                      initial={reduceMotion ? false : "hidden"}
                      animate="visible"
                      className="space-y-2.5"
                    >
                      {group.map((task, index) => (
                        <motion.div
                          key={task.id}
                          variants={itemVariants}
                          animate={reduceMotion ? blurIn.animate : undefined}
                          transition={reduceMotion ? { duration: 0 } : undefined}
                          custom={index}
                          layout={reduceMotion ? false : "position"}
                          layoutDependency={groups}
                          className="rounded-card glass-tile glass-tile-hover p-3.5"
                        >
                          <TaskCardBody task={task} linked={linkLabel(task)} onEdit={() => setSheet({ open: true, editing: task.id, preset: task.status })} />
                          <div className="mt-3 flex flex-wrap gap-1.5">
                            {TASK_STATUSES.filter((s) => s !== status).map((s) => (
                              <motion.button
                                key={s}
                                whileTap={{ scale: 0.97 }}
                                type="button"
                                onClick={() => moveTask(task, s)}
                                className="glass-btn-base glass-btn-outline rounded-full px-2.5 py-0.5 text-2xs font-medium text-muted-foreground hover:text-foreground"
                              >
                                → {s}
                              </motion.button>
                            ))}
                          </div>
                        </motion.div>
                      ))}
                      {group.length === 0 && (
                        <div className="rounded-card glass-section border-dashed px-3 py-8 text-center text-xs text-muted-foreground">
                          Nothing here
                        </div>
                      )}
                    </motion.div>
                  </section>
                );
              })}
            </div>
          ) : (
            /* Mobile: collapsible accordions per status */
            <div className="space-y-3 md:hidden">
              {TASK_STATUSES.map((status, statusIndex) => {
                const group = groups.get(status) ?? [];
                const isOpen = openSection === status;
                const panelId = `${accordionId}-${statusIndex}`;
                return (
                  <motion.section key={status} layout={reduceMotion ? false : "position"} layoutDependency={openSection} className="rounded-card glass-section overflow-hidden">
                    <button
                      type="button"
                      aria-expanded={isOpen}
                      aria-controls={panelId}
                      className="flex min-h-11 w-full items-center justify-between px-4 py-3"
                      onClick={() => {
                        haptics.selection();
                        setOpenSection(isOpen ? null : status);
                      }}
                    >
                      <span className="flex items-center gap-2 text-sm font-medium text-foreground">
                        {status}
                        <span className="flex h-5 items-center rounded-full border border-border bg-surface px-2 font-mono text-2xs font-semibold tabular-nums text-foreground/80">
                          {group.length}
                        </span>
                      </span>
                      <ChevronDown
                        className={cn(
                          "h-4 w-4 text-muted-foreground transition-transform",
                          isOpen && "rotate-180"
                        )}
                      />
                    </button>
                    <div id={panelId} aria-hidden={!isOpen} inert={!isOpen}>
                      <AnimatePresence initial={false}>
                        {isOpen && (
                          <motion.div
                            key={panelId}
                            initial={reduceMotion ? false : { opacity: 0 }}
                            animate={{ opacity: 1 }}
                            exit={{ opacity: 0 }}
                            transition={reduceMotion ? { duration: 0 } : blurInTransition}
                            className="overflow-hidden"
                          >
                            <motion.div
                              variants={listVariants}
                              initial={reduceMotion ? false : "hidden"}
                              animate="visible"
                              className="space-y-2.5 border-t border-border p-3"
                            >
                              {group.map((task, index) => (
                                <motion.div
                                  key={task.id}
                                  variants={itemVariants}
                                  animate={reduceMotion ? blurIn.animate : undefined}
                                  transition={reduceMotion ? { duration: 0 } : undefined}
                                  custom={index}
                                  layout={reduceMotion ? false : "position"}
                                  layoutDependency={groups}
                                  className="rounded-field glass-tile p-3"
                                >
                                  <TaskCardBody
                                    task={task}
                                    linked={linkLabel(task)}
                                    onEdit={() => setSheet({ open: true, editing: task.id, preset: task.status })}
                                  />
                                  <div className="mt-3 flex flex-wrap gap-1.5">
                                    {TASK_STATUSES.filter((s) => s !== status).map((s) => (
                                      <motion.button
                                        key={s}
                                        whileTap={{ scale: 0.97 }}
                                        type="button"
                                        onClick={() => moveTask(task, s)}
                                        className="glass-btn-base glass-btn-outline min-h-11 h-auto rounded-full px-3 text-2xs font-medium text-muted-foreground"
                                      >
                                        → {s}
                                      </motion.button>
                                    ))}
                                  </div>
                                </motion.div>
                              ))}
                              {group.length === 0 && (
                                <p className="px-1 py-2 text-center text-xs text-muted-foreground">
                                  Nothing here
                                </p>
                              )}
                            </motion.div>
                          </motion.div>
                        )}
                      </AnimatePresence>
                    </div>
                  </motion.section>
                );
              })}
            </div>
          )}
        </>
      )}

      {/* Floating add button with glowing Framer glass aesthetic */}
      <FabPlus
        label="Add task"
        onClick={() => setSheet({ open: true, editing: null, preset: "To do" })}
      />

      <FormSheet
        open={sheet.open}
        onClose={closeSheet}
        title={sheet.editing ? "Edit task" : "Add task"}
      >
        {/* FormSheet gates mounting and retains the form throughout its exit. */}
        <TaskForm
          item={editing}
          presetStatus={sheet.open ? sheet.preset : "To do"}
          onClose={closeSheet}
        />
      </FormSheet>
    </div>
  );
}

function TaskCardBody({
  task,
  linked,
  onEdit,
}: {
  task: Task;
  linked: string | null;
  onEdit: () => void;
}) {
  return (
    <div>
      <div className="flex items-start justify-between gap-2">
        <p className="min-w-0 flex-1 break-words text-sm font-medium text-foreground">
          {task.title}
        </p>
        <button
          type="button"
          aria-label="Edit task"
          onClick={onEdit}
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-field text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
        >
          <Pencil className="h-3.5 w-3.5" />
        </button>
      </div>
      {task.description && (
        <p className="mt-1 line-clamp-2 text-xs text-muted-foreground">
          {task.description}
        </p>
      )}
      {task.notes && (
        <p className="mt-1.5 flex items-start gap-1.5 border-l-2 border-accent/40 pl-2 text-xs text-muted-foreground">
          <StickyNote className="mt-0.5 h-3 w-3 shrink-0" />
          <span className="line-clamp-2">{task.notes}</span>
        </p>
      )}
      <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
        <PriorityPill priority={task.priority} />
        {task.due_date && <CountdownPill date={task.due_date} />}
        {linked && (
          <span className="inline-flex max-w-40 items-center gap-1 truncate rounded-full border border-accent/30 bg-accent-soft px-2 py-0.5 text-2xs font-medium text-accent">
            <Link2 className="h-3 w-3 shrink-0" />
            <span className="truncate">{linked}</span>
          </span>
        )}
        {task.category && (
          <span className="rounded-full border border-border bg-surface px-2 py-0.5 text-2xs font-medium text-muted-foreground">
            {task.category}
          </span>
        )}
      </div>
    </div>
  );
}
