"use client";

import * as React from "react";
import { motion } from "framer-motion";
import { Spinner } from "@/components/shared/spinner";
import { Eye, EyeOff, Pencil, Plus, Trash2, X } from "lucide-react";
import { toast } from "sonner";
import { ColorDot, NOTE_COLORS } from "@/components/notes/color-dot";
import { NoteGrid } from "@/components/notes/note-grid";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { deleteNote, saveNote } from "@/lib/actions/notes";
import { useCreateShortcut, usePendingCreate } from "@/lib/create-bus";
import { relativeTime } from "@/lib/dates";
import { haptics } from "@/lib/haptics";
import { useIsMobile } from "@/lib/hooks";
import { updateNotePrivacy } from "@/lib/notes-privacy";
import { FabPlus } from "@/components/shared/fab-plus";
import type { NoteListItem } from "@/lib/types";
import { cn } from "@/lib/utils";
import { ModalShell } from "@/components/shared/modal-shell";

export function NotesView({ notes }: { notes: NoteListItem[] }) {
  const [viewingId, setViewingId] = React.useState<string | null>(null);
  const [creating, setCreating] = React.useState(false);
  const [editing, setEditing] = React.useState(false);

  // Draft state while creating or editing in place.
  const [title, setTitle] = React.useState("");
  const [content, setContent] = React.useState("");
  const [color, setColor] = React.useState("gray");
  const [pinned, setPinned] = React.useState(false);
  const [busy, setBusy] = React.useState(false);
  // Optimistic privacy overrides keyed by note id. Privacy mutations do not
  // revalidate the route, so the local value remains responsive while the
  // database write completes.
  const [privacy, setPrivacy] = React.useState<Record<string, boolean>>({});
  const [privacyPending, setPrivacyPending] = React.useState<Record<string, boolean>>({});

  const isMobile = useIsMobile();
  const viewing = notes.find((n) => n.id === viewingId) ?? null;

  const sorted = React.useMemo(
    () =>
      [...notes].sort((a, b) => {
        if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
        return new Date(b.updated_at).getTime() - new Date(a.updated_at).getTime();
      }),
    [notes]
  );

  const openNew = () => {
    setTitle("");
    setContent("");
    setColor("gray");
    setPinned(false);
    setCreating(true);
    setViewingId(null);
    setEditing(false);
  };

  // The mobile tab bar's "+" and the hub's quick-action pill both land here.
  useCreateShortcut(openNew);
  usePendingCreate(openNew);

  const openNote = React.useCallback((note: NoteListItem) => {
    setTitle(note.title);
    setContent(note.content ?? "");
    setColor(note.color);
    setPinned(note.pinned);
    setViewingId(note.id);
    setCreating(false);
    setEditing(false);
  }, []);

  const close = () => {
    setViewingId(null);
    setCreating(false);
    setEditing(false);
  };

  const save = async () => {
    if (!title.trim()) {
      haptics.error();
      toast.error("A note needs a title");
      return;
    }
    setBusy(true);
    const result = await saveNote(
      { title: title.trim(), content, color, pinned },
      creating ? undefined : viewingId ?? undefined
    );
    setBusy(false);
    if (result.error) {
      haptics.error();
      toast.error(result.error);
      return;
    }
    haptics.success();
    toast.success(creating ? "Note added" : "Note saved");
    close();
  };

  const remove = async () => {
    if (!viewingId) return;
    setBusy(true);
    const result = await deleteNote(viewingId);
    setBusy(false);
    if (result.error) {
      haptics.error();
      toast.error(result.error);
      return;
    }
    haptics.delete();
    toast.success("Note deleted");
    close();
  };

  const isHidden = (note: NoteListItem) => privacy[note.id] ?? note.private;

  const togglePrivacy = React.useCallback(async (note: NoteListItem) => {
    if (privacyPending[note.id]) return;

    const next = !(privacy[note.id] ?? note.private);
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
  }, [privacy, privacyPending]);

  const startEditing = () => {
    if (!viewing) return;
    haptics.tap();
    setTitle(viewing.title);
    setContent(viewing.content ?? "");
    setColor(viewing.color);
    setPinned(viewing.pinned);
    setEditing(true);
  };

  const overlayOpen = creating || viewing !== null;

  return (
    <div className="relative pb-24 md:pb-28">
      {sorted.length === 0 && !creating ? (
        <div className="flex flex-col items-center rounded-card glass-section border-dashed px-6 py-14 text-center">
          <p className="text-sm text-muted-foreground">
            No notes yet. Write your first one.
          </p>
          <motion.button
            whileTap={{ scale: 0.97 }}
            type="button"
            onClick={openNew}
            className="mt-4 glass-btn-base glass-btn-primary h-11 gap-2 rounded-field px-4 text-sm md:h-10"
          >
            <Plus className="h-4 w-4" /> Add note
          </motion.button>
        </div>
      ) : (
        <NoteGrid
          notes={sorted}
          privacy={privacy}
          privacyPending={privacyPending}
          onOpen={openNote}
          onTogglePrivacy={togglePrivacy}
        />
      )}

      {/* Floating add button with glowing Framer glass aesthetic */}
      <FabPlus label="Add note" onClick={openNew} />

      {/* Full view on mobile, centered on desktop — same view turns editable */}
      <ModalShell open={overlayOpen} onClose={close} variant={isMobile ? "sheet" : "centered"}>
        <div className="flex shrink-0 items-center justify-between border-b border-border bg-muted/60 px-4 py-3.5 md:px-5">
          {editing || creating ? (
            <Input
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Note title"
              /* px-0 put the title text hard against the modal edge, 12px left
                 of the body below it (px-5 container + px-3 field). pl-3 lands
                 it on the same left edge as the content, matching the h2 in
                 view mode so toggling edit doesn't shift the title. */
              className="mr-2 h-9 border-transparent bg-transparent pl-3 pr-0 text-base font-semibold focus:border-transparent focus:ring-0"
              autoFocus
            />
          ) : (
            <h2 className="flex min-w-0 items-center gap-2 pl-3 text-base font-semibold tracking-tight text-foreground">
              {viewing && viewing.color !== "gray" && (
                <ColorDot color={viewing.color} />
              )}
              <span className="truncate">{viewing?.title}</span>
            </h2>
          )}
          <motion.button
            whileTap={{ scale: 0.97 }}
            type="button"
            onClick={close}
            aria-label="Close"
            className="glass-btn-base glass-btn-ghost flex h-11 w-11 shrink-0 items-center justify-center rounded-field text-muted-foreground hover:text-foreground"
          >
            <X className="h-4 w-4" />
          </motion.button>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto px-4 py-4 md:px-6">
          {editing || creating ? (
            <div className="space-y-4">
              <Textarea
                value={content}
                onChange={(e) => setContent(e.target.value)}
                rows={10}
                placeholder="Start writing…"
                className="resize-none glass-input"
              />
              <div className="flex items-center gap-2">
                <Label className="mr-1">Color</Label>
                {Object.keys(NOTE_COLORS).map((c) => (
                  <button
                    key={c}
                    type="button"
                    aria-label={`Color ${c}`}
                    onClick={() => {
                      haptics.selection();
                      setColor(c);
                    }}
                    className={cn(
                      "flex h-11 w-11 items-center justify-center rounded-full transition-transform hover:scale-110",
                      color === c && "ring-2 ring-accent ring-offset-2 ring-offset-surface"
                    )}
                  >
                    <ColorDot color={c} className="h-3.5 w-3.5" />
                  </button>
                ))}
                <label className="ml-auto flex min-h-11 items-center gap-1.5 text-xs font-medium text-muted-foreground cursor-pointer">
                  <input
                    type="checkbox"
                    checked={pinned}
                    onChange={(e) => {
                      haptics.toggle(e.target.checked);
                      setPinned(e.target.checked);
                    }}
                    className="h-4 w-4 accent-accent rounded"
                  />
                  Pin
                </label>
              </div>
            </div>
          ) : (
            <>
              {viewing?.content ? (
                <p className="whitespace-pre-wrap break-words text-sm leading-relaxed text-foreground">
                  {viewing.content}
                </p>
              ) : (
                <p className="text-sm text-muted-foreground">Empty note.</p>
              )}
              <p className="mt-6 text-2xs text-muted-foreground">
                Edited {relativeTime(viewing?.updated_at ?? new Date().toISOString())}
              </p>
            </>
          )}
        </div>

        <div className="flex shrink-0 items-center gap-2 border-t border-border bg-muted/60 px-4 pb-safe pt-3.5 md:px-5 md:pb-3.5">
          {editing || creating ? (
            <>
              <Button size="lg" className="flex-1" disabled={busy} onClick={save}>
                {busy ? "Saving…" : creating ? "Add note" : "Save"}
              </Button>
              <Button size="lg" variant="outline" onClick={close}>
                Cancel
              </Button>
            </>
          ) : (
            <>
              <Button size="lg" variant="outline" className="flex-1" onClick={startEditing}>
                <Pencil className="h-4 w-4" /> Edit
              </Button>
              {viewing?.content && (
                <Button
                  size="lg"
                  variant="ghost"
                  disabled={privacyPending[viewing.id]}
                  aria-busy={privacyPending[viewing.id]}
                  aria-label={
                    privacyPending[viewing.id]
                      ? "Updating note visibility"
                      : isHidden(viewing)
                        ? "Show preview on notes page"
                        : "Hide preview on notes page"
                  }
                  title={isHidden(viewing) ? "Show preview" : "Hide preview"}
                  onClick={() => togglePrivacy(viewing)}
                >
                  {privacyPending[viewing.id] ? (
                    <Spinner />
                  ) : isHidden(viewing) ? (
                    <EyeOff className="h-4 w-4" />
                  ) : (
                    <Eye className="h-4 w-4" />
                  )}
                </Button>
              )}
              <Button
                size="lg"
                variant="ghost"
                className="text-danger hover:bg-danger-soft hover:text-danger"
                onClick={remove}
                disabled={busy}
              >
                <Trash2 className="h-4 w-4" />
              </Button>
            </>
          )}
        </div>
      </ModalShell>
    </div>
  );
}
