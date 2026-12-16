"use client";

import * as React from "react";
import { Pencil } from "lucide-react";
import { toast } from "sonner";
import { Textarea } from "@/components/ui/textarea";
import { haptics } from "@/lib/haptics";

/** Inline quick-edit for a record's notes field. Calls a notes-only server
 *  action; the record re-renders with fresh data after revalidation. */
export function NotesInline({
  notes,
  onSave,
}: {
  notes: string | null;
  onSave: (notes: string) => Promise<{ error?: string }>;
}) {
  const [value, setValue] = React.useState(notes ?? "");
  const [editing, setEditing] = React.useState(false);
  const [draft, setDraft] = React.useState("");
  const [busy, setBusy] = React.useState(false);

  React.useEffect(() => setValue(notes ?? ""), [notes]);

  const start = () => {
    haptics.tap();
    setDraft(value);
    setEditing(true);
  };

  const save = async () => {
    setBusy(true);
    let result: { error?: string };
    try {
      result = await onSave(draft);
    } catch {
      result = { error: "We couldn't save these notes. Please try again." };
    }
    setBusy(false);
    if (result.error) {
      haptics.error();
      toast.error(result.error);
      return;
    }
    haptics.success();
    setValue(draft.trim());
    setEditing(false);
    toast.success("Notes saved");
  };

  return (
    <div>
      <div className="flex items-center justify-between">
        <span className="text-2xs font-medium uppercase tracking-wide text-muted-foreground">
          Notes
        </span>
        {!editing && (
          <button
            type="button"
            aria-label="Edit notes"
            onClick={start}
            className="flex h-11 w-11 items-center justify-center rounded-field text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
          >
            <Pencil className="h-3.5 w-3.5" />
          </button>
        )}
      </div>
      {editing ? (
        <div className="mt-2 space-y-2">
          <Textarea
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            rows={4}
            autoFocus
            placeholder="Add notes…"
          />
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={busy}
              onClick={save}
              className="glass-btn-base glass-btn-primary h-11 rounded-field px-3.5 text-sm md:h-9"
            >
              {busy ? "Saving…" : "Save notes"}
            </button>
            <button
              type="button"
              onClick={() => {
                haptics.tapLight();
                setEditing(false);
              }}
              className="glass-btn-base glass-btn-outline h-11 rounded-field px-3.5 text-sm md:h-9"
            >
              Cancel
            </button>
          </div>
        </div>
      ) : value ? (
        <p className="mt-1.5 whitespace-pre-wrap break-words text-xs leading-relaxed text-foreground">
          {value}
        </p>
      ) : (
        <p className="mt-1.5 text-xs text-muted-foreground">No notes yet.</p>
      )}
    </div>
  );
}