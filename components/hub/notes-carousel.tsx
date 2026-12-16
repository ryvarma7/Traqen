"use client";

import * as React from "react";
import Link from "next/link";
import { motion } from "framer-motion";
import { ChevronRight, Eye, EyeOff, StickyNote } from "lucide-react";
import { Spinner } from "@/components/shared/spinner";
import { toast } from "sonner";
import { ColorDot } from "@/components/notes/color-dot";
import { SegmentedTabs } from "@/components/hub/segmented-tabs";
import { relativeTime } from "@/lib/dates";
import { haptics } from "@/lib/haptics";
import { updateNotePrivacy } from "@/lib/notes-privacy";
import { useMotionPreferences } from "@/components/shared/motion-provider";
import { blurIn, listItemTransition } from "@/lib/motion";

export type NotePreview = {
  id: string;
  title: string;
  content: string | null;
  color: string;
  pinned: boolean;
  private: boolean;
  updated_at: string;
};

/** Body text → up to three bullet lines. The cards are deliberately short, so
 *  three lines is what fits before the fade mask. */
const PREVIEW_LINES = 3;

/**
 * Horizontally scrolling row of note previews, deliberately running past the
 * right edge of the card so it reads as scrollable.
 *
 * "Recents" and "Pinned" stand in for the reference's Recents/Suggested pair —
 * pinned is a real field on Traqen notes, whereas "suggested" would be a new
 * ranking feature and this pass is visual only.
 */
export function NotesCarousel({ notes }: { notes: NotePreview[] }) {
  const reducedMotion = useMotionPreferences();
  const [tab, setTab] = React.useState<"recent" | "pinned">("recent");
  /** Optimistic overrides, mirroring the notes page: the card flips instantly
   *  and rolls back if the write fails. */
  const [privacy, setPrivacy] = React.useState<Record<string, boolean>>({});
  const [privacyPending, setPrivacyPending] = React.useState<Record<string, boolean>>({});

  const isHidden = (note: NotePreview) => privacy[note.id] ?? note.private;

  const togglePrivacy = async (note: NotePreview) => {
    if (privacyPending[note.id]) return;

    const next = !isHidden(note);
    haptics.toggle(next);
    setPrivacy((prev) => ({ ...prev, [note.id]: next }));
    setPrivacyPending((prev) => ({ ...prev, [note.id]: true }));

    let error: string | undefined;
    try {
      const result = await updateNotePrivacy(note.id, next);
      error = result.error;
    } catch {
      error = "Unable to update note visibility.";
    } finally {
      setPrivacyPending((prev) => {
        const nextPending = { ...prev };
        delete nextPending[note.id];
        return nextPending;
      });
    }

    if (error) {
      setPrivacy((prev) => ({ ...prev, [note.id]: !next }));
      haptics.error();
      toast.error(error);
    }
  };

  const visible = React.useMemo(() => {
    const sorted = [...notes].sort(
      (a, b) => new Date(b.updated_at).getTime() - new Date(a.updated_at).getTime()
    );
    return tab === "pinned" ? sorted.filter((n) => n.pinned) : sorted;
  }, [notes, tab]);

  return (
    <section className="panel mb-4 overflow-hidden" aria-label="Notes">
      <header className="flex items-center justify-between gap-3 px-4 pt-4 md:px-5">
        <h2 className="text-base font-medium tracking-tight text-foreground">
          Notes
          <span className="ml-2 text-2xs font-normal text-muted-foreground/70">
            {visible.length}
          </span>
        </h2>
        <div className="flex items-center gap-2">
          <SegmentedTabs
            tabs={[
              { key: "recent", label: "Recents" },
              { key: "pinned", label: "Pinned" },
            ]}
            value={tab}
            onChange={setTab}
          />
          <Link
            href="/notes"
            aria-label="All notes"
            className="rounded-field p-1 text-muted-foreground transition-colors hover:bg-white/5 hover:text-foreground"
          >
            <ChevronRight className="h-4 w-4" strokeWidth={1.75} />
          </Link>
        </div>
      </header>

      {visible.length === 0 ? (
        <p className="px-4 py-8 text-center text-sm text-muted-foreground/70 md:px-5">
          {tab === "pinned" ? "No pinned notes yet." : "No notes yet."}
        </p>
      ) : (
        <div className="no-scrollbar mt-3 flex gap-3 overflow-x-auto px-4 pb-4 md:px-5">
          {visible.map((note, i) => (
            <motion.div
              key={note.id}
              initial={reducedMotion ? false : blurIn.initial}
              animate={blurIn.animate}
              transition={reducedMotion ? { duration: 0 } : listItemTransition(i)}
              className="w-60 shrink-0 sm:w-64"
            >
              <Link
                href="/notes"
                className="block h-44 rounded-card border border-white/10 bg-card-hover p-3.5 transition-colors hover:border-white/20"
              >
                <div className="mb-2.5 flex items-center justify-between gap-2">
                  <span className="flex items-center gap-1.5 text-2xs font-medium text-muted-foreground">
                    <StickyNote className="h-3 w-3" strokeWidth={1.75} />
                    Note
                    <ColorDot color={note.color} />
                  </span>
                  <span className="flex shrink-0 items-center gap-1">
                    <span suppressHydrationWarning className="text-2xs text-muted-foreground/60">
                      {relativeTime(note.updated_at)}
                    </span>
                    {note.content && (
                      <button
                        type="button"
                        /* The card is a Link; without this the toggle would
                           also navigate to /notes. */
                        onClick={(e) => {
                          e.preventDefault();
                          e.stopPropagation();
                          togglePrivacy(note);
                        }}
                        disabled={privacyPending[note.id]}
                        aria-busy={privacyPending[note.id]}
                        aria-label={
                          privacyPending[note.id]
                            ? "Updating note visibility"
                            : isHidden(note)
                              ? "Show preview on overview"
                              : "Hide preview on overview"
                        }
                        title={isHidden(note) ? "Show preview" : "Hide preview"}
                        className="relative z-10 -mr-1 rounded-field p-1 text-muted-foreground transition-colors hover:bg-white/5 hover:text-foreground disabled:cursor-wait disabled:opacity-70"
                      >
                        {privacyPending[note.id] ? (
                          <Spinner />
                        ) : isHidden(note) ? (
                          <EyeOff className="h-3.5 w-3.5" />
                        ) : (
                          <Eye className="h-3.5 w-3.5" />
                        )}
                      </button>
                    )}
                  </span>
                </div>

                <p className="line-clamp-2 text-sm font-semibold leading-snug tracking-tight text-foreground">
                  {note.title}
                </p>

                {/* Bulleted preview, masked at the bottom so the text fades
                    instead of being cut on a hard edge. */}
                {isHidden(note) ? (
                  <p className="mt-2 text-2xs italic text-muted-foreground/70">
                    Content hidden
                  </p>
                ) : (
                  <div className="fade-bottom mt-2 max-h-14 overflow-hidden">
                    <ul className="space-y-1">
                      {previewLines(note.content).map((line, idx) => (
                        <li
                          key={idx}
                          className="flex gap-1.5 text-2xs leading-relaxed text-muted-foreground"
                        >
                          <span aria-hidden className="mt-1.5 h-0.5 w-0.5 shrink-0 rounded-full bg-muted-foreground/60" />
                          <span className="line-clamp-1">{line}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </Link>
            </motion.div>
          ))}
        </div>
      )}
    </section>
  );
}

/** Body text → a few bullet lines, so a note's structure previews. */
function previewLines(content: string | null): string[] {
  if (!content) return [];
  return content
    .split(/\r?\n+/)
    .map((l) => l.replace(/^[-*•]\s*/, "").trim())
    .filter(Boolean)
    .slice(0, PREVIEW_LINES);
}
