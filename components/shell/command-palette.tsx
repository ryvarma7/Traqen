"use client";

import * as React from "react";
import dynamic from "next/dynamic";

/**
 * Lightweight shell for the command palette. It owns the global shortcut
 * listener (Ctrl/Cmd+K, "/" outside inputs, and the `traqen:command` window
 * event) and only loads the dialog chunk after the palette is opened once.
 */

const CommandPaletteDialog = dynamic(
  () =>
    import("@/components/shell/command-palette-dialog").then(
      (mod) => mod.CommandPaletteDialog
    ),
  { ssr: false }
);

export const COMMAND_EVENT = "traqen:command";

/** Broadcast "open the command palette" (or "open it in capture mode"). */
export function openCommandPalette(options?: { capture?: boolean }) {
  window.dispatchEvent(
    new CustomEvent(COMMAND_EVENT, { detail: { capture: Boolean(options?.capture) } })
  );
}

function isTypingTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return true;
  return target.isContentEditable;
}

export function CommandPalette() {
  const [mounted, setMounted] = React.useState(false);
  const [open, setOpen] = React.useState(false);
  const [capture, setCapture] = React.useState(false);

  React.useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && !event.altKey && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setCapture(false);
        setMounted(true);
        setOpen((prev) => !prev);
        return;
      }
      if (
        event.key === "/" &&
        !event.metaKey &&
        !event.ctrlKey &&
        !event.altKey &&
        !isTypingTarget(event.target)
      ) {
        event.preventDefault();
        setCapture(false);
        setMounted(true);
        setOpen(true);
      }
    };

    const onCommand = (event: Event) => {
      const detail = (event as CustomEvent<{ capture?: boolean }>).detail;
      setCapture(Boolean(detail?.capture));
      setMounted(true);
      setOpen(true);
    };

    document.addEventListener("keydown", onKeyDown);
    window.addEventListener(COMMAND_EVENT, onCommand);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      window.removeEventListener(COMMAND_EVENT, onCommand);
    };
  }, []);

  if (!mounted) return null;

  return (
    <CommandPaletteDialog
      open={open}
      initialCapture={capture}
      onClose={() => {
        setOpen(false);
        setCapture(false);
      }}
    />
  );
}
