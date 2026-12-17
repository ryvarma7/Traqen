"use client";

import * as React from "react";
import dynamic from "next/dynamic";
import { motion } from "framer-motion";
import { GraduationCap, Plus } from "lucide-react";
import { toast } from "sonner";
import { FabPlus } from "@/components/shared/fab-plus";
import { useEverOpened } from "@/lib/use-ever-opened";

const ImportTrackModal = dynamic(
  () =>
    import("@/components/tracks/import-track-modal").then(
      (mod) => mod.ImportTrackModal
    ),
  { ssr: false }
);
const ConfirmDialog = dynamic(
  () =>
    import("@/components/tracks/confirm-dialog").then((mod) => mod.ConfirmDialog),
  { ssr: false }
);
import { useMotionPreferences } from "@/components/shared/motion-provider";
import { TrackCard, type TrackCardData } from "@/components/tracks/track-card";
import { deleteTrack } from "@/lib/actions/tracks";
import {
  useCreateShortcut,
  usePendingCreate,
  usePendingTrackPlanResume,
} from "@/lib/create-bus";
import { haptics } from "@/lib/haptics";
import { cn } from "@/lib/utils";
import { useLearningPlanBackground } from "@/components/tracks/learning-plan-background";

export type TrackSummary = TrackCardData & {
  created_at: string;
};

/** Which tracks the list shows. */
type FilterKey = "all" | "active" | "done";

const FILTERS: { key: FilterKey; label: string }[] = [
  { key: "active", label: "Active" },
  { key: "done", label: "Done" },
  { key: "all", label: "All" },
];

/** How the tracks are ordered. */
type SortKey = "next" | "recent" | "progress";

const SORTS: { key: SortKey; label: string }[] = [
  { key: "next", label: "Next up" },
  { key: "recent", label: "Recent" },
  { key: "progress", label: "Progress" },
];

export function TracksView({ tracks }: { tracks: TrackSummary[] }) {
  const reduceMotion = useMotionPreferences();
  const { job: backgroundJob } = useLearningPlanBackground();
  const [importOpen, setImportOpen] = React.useState(false);
  const [resumeReady, setResumeReady] = React.useState(false);
  const [filter, setFilter] = React.useState<FilterKey>("active");
  const [sort, setSort] = React.useState<SortKey>("next");
  const [pendingDelete, setPendingDelete] = React.useState<TrackCardData | null>(null);
  const [deleting, setDeleting] = React.useState(false);
  const importMounted = useEverOpened(importOpen);
  const confirmMounted = useEverOpened(pendingDelete !== null);

  // The mobile tab bar's "+" and the hub's quick-action pill both land here.
  useCreateShortcut(() => setImportOpen(true));
  usePendingCreate(() => setImportOpen(true));
  usePendingTrackPlanResume(() => {
    if (backgroundJob?.status === "ready" && backgroundJob.background) {
      setResumeReady(true);
      setImportOpen(true);
      return;
    }
    if (backgroundJob?.status === "generating") {
      toast.message("Your learning plan is still building", {
        description: "We’ll let you know here when it’s ready.",
      });
      return;
    }
    // No ready background job (e.g. after a reload or it was dismissed):
    // open the planner instead of silently doing nothing.
    setImportOpen(true);
  });

  const closeImport = () => {
    setImportOpen(false);
    setResumeReady(false);
  };

  const remove = async (track: TrackCardData) => {
    setDeleting(true);
    let result: { error?: string };
    try {
      result = await deleteTrack(track.id);
    } catch {
      result = { error: "We couldn't delete this track. Please try again." };
    }
    setDeleting(false);
    if (result.error) {
      haptics.error();
      toast.error(result.error);
    } else {
      haptics.delete();
      toast.success("Track deleted");
      setPendingDelete(null);
    }
  };

  const visible = React.useMemo(() => {
    const filtered = tracks.filter((track) => {
      if (filter === "active") return track.status === "In progress";
      if (filter === "done") return track.status === "Completed";
      return true;
    });

    return filtered.sort((a, b) => {
      if (sort === "next") {
        // Soonest first. An undated step is not chasing anything, so it
        // sinks to the bottom rather than to the top.
        const ad = a.nextDate ?? "9999-12-31";
        const bd = b.nextDate ?? "9999-12-31";
        if (ad !== bd) return ad < bd ? -1 : 1;
        return a.title.localeCompare(b.title);
      }
      if (sort === "progress") {
        const ap = a.total > 0 ? a.done / a.total : 0;
        const bp = b.total > 0 ? b.done / b.total : 0;
        if (ap !== bp) return bp - ap;
        return a.title.localeCompare(b.title);
      }
      return b.created_at.localeCompare(a.created_at);
    });
  }, [tracks, filter, sort]);

  if (tracks.length === 0) {
    return (
      <div className="relative pb-24 md:pb-28">
        <div className="flex flex-col items-center rounded-card glass-section border-dashed px-6 py-16 text-center">
          <span className="mb-4 flex h-12 w-12 items-center justify-center rounded-card bg-white/6 border border-white/12">
            <GraduationCap className="h-5 w-5 text-muted-foreground" />
          </span>
          <p className="text-sm font-medium text-foreground">No tracks yet</p>
          <p className="mt-1 max-w-sm text-xs leading-relaxed text-muted-foreground">
            Create a focused learning plan with Traqen&apos;s in-app AI planner,
            then follow your visual roadmap step by step.
          </p>
          <motion.button
            whileTap={reduceMotion ? undefined : { scale: 0.97 }}
            type="button"
            onClick={() => setImportOpen(true)}
            className="mt-5 glass-btn-base glass-btn-primary h-11 gap-2 rounded-field px-4 text-sm md:h-10"
          >
            <Plus className="h-4 w-4" /> Create a learning plan
          </motion.button>
        </div>

        <FabPlus label="Create learning plan" onClick={() => setImportOpen(true)} />
        {importMounted && (
          <ImportTrackModal open={importOpen} onClose={closeImport} resumeReady={resumeReady} />
        )}
      </div>
    );
  }

  return (
    <div className="relative pb-24 md:pb-28">
      {/* Filter and sort. The list has no table headers to click, so the
          controls sit above the grid. */}
      <div className="mb-4 flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between sm:gap-3">
        <div
          className="no-scrollbar relative inline-flex w-full overflow-x-auto rounded-field border border-border bg-muted/60 p-1 sm:w-auto"
          role="group"
          aria-label="Filter tracks"
        >
          {FILTERS.map((option) => (
            <button
              key={option.key}
              type="button"
              onClick={() => {
                haptics.selection();
                setFilter(option.key);
              }}
              aria-pressed={filter === option.key}
              className={cn(
                "focus-ring min-h-11 min-w-11 shrink-0 rounded-[7px] px-3 py-1.5 text-xs font-medium transition-colors lg:min-h-0 lg:min-w-0",
                filter === option.key
                  ? "border border-white/10 bg-white/[0.06] text-foreground"
                  : "border border-transparent text-muted-foreground hover:text-foreground"
              )}
            >
              {option.label}
            </button>
          ))}
        </div>

        <div
          className="no-scrollbar relative inline-flex w-full overflow-x-auto rounded-field border border-border bg-muted/60 p-1 sm:w-auto"
          role="group"
          aria-label="Sort tracks"
        >
          {SORTS.map((option) => (
            <button
              key={option.key}
              type="button"
              onClick={() => {
                haptics.selection();
                setSort(option.key);
              }}
              aria-pressed={sort === option.key}
              className={cn(
                "focus-ring min-h-11 min-w-11 shrink-0 rounded-[7px] px-3 py-1.5 text-xs font-medium transition-colors lg:min-h-0 lg:min-w-0",
                sort === option.key
                  ? "border border-white/10 bg-white/[0.06] text-foreground"
                  : "border border-transparent text-muted-foreground hover:text-foreground"
              )}
            >
              {option.label}
            </button>
          ))}
        </div>
      </div>

      {visible.length === 0 ? (
        <p className="rounded-card glass-section px-6 py-14 text-center text-sm text-muted-foreground/70">
          No tracks in this view.
        </p>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {visible.map((track) => (
            <TrackCard
              key={track.id}
              track={track}
              onDelete={(card) => setPendingDelete(card)}
            />
          ))}
        </div>
      )}

      {/* Floating create button */}
      <FabPlus label="Create learning plan" onClick={() => setImportOpen(true)} />

      {importMounted && (
        <ImportTrackModal open={importOpen} onClose={closeImport} resumeReady={resumeReady} />
      )}
      {confirmMounted && (
        <ConfirmDialog
          open={pendingDelete !== null}
          onClose={() => setPendingDelete(null)}
          onConfirm={() => pendingDelete && void remove(pendingDelete)}
          busy={deleting}
          title="Delete this track?"
          confirmLabel="Delete track"
          body={
            <p>
              This permanently removes “{pendingDelete?.title}” and all of its
              phases and steps. This can&apos;t be undone.
            </p>
          }
        />
      )}
    </div>
  );
}
