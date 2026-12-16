"use client";

import * as React from "react";
import { useRouter, useSearchParams } from "next/navigation";

/**
 * Tiny bus that lets the floating mobile tab bar's "+" open whichever create
 * sheet the current page already owns.
 *
 * Each page's create form lives in local state deep inside its view component
 * (TasksView holds `sheet.open`, NotesView holds its own, and so on). Lifting
 * that state into the shell would mean rewriting every view's props and
 * threading the sheet back down — a lot of churn for one button. Instead the
 * bar broadcasts an intent and each view subscribes, so the exact same
 * `openNew()` that the old floating "+" button called is what fires now.
 */
const CREATE_EVENT = "traqen:create";

/** Broadcast "the user asked to create something on this page". */
export function requestCreate() {
  window.dispatchEvent(new Event(CREATE_EVENT));
}

/**
 * Run `handler` when the shell's "+" is tapped. Views that have nothing to
 * create simply don't call this, and the button hides itself on those routes.
 *
 * The handler is held in a ref so a view can pass an inline arrow function
 * without re-subscribing on every render.
 */
export function useCreateShortcut(handler: () => void) {
  const ref = React.useRef(handler);
  ref.current = handler;

  React.useEffect(() => {
    const onCreate = () => ref.current();
    window.addEventListener(CREATE_EVENT, onCreate);
    return () => window.removeEventListener(CREATE_EVENT, onCreate);
  }, []);
}

/**
 * Runs `handler` once when a query parameter is present, then strips that
 * single key from the URL. A "fired" ref keyed by the param value ensures the
 * handler runs once even if the router update lags behind or the component
 * mounts while the param is still present.
 */
function usePendingParam(
  key: string,
  handler: () => void
): void {
  const ref = React.useRef(handler);
  ref.current = handler;

  const router = useRouter();
  const searchParams = useSearchParams();
  const value = searchParams.get(key);
  const firedFor = React.useRef<string | null>(null);

  React.useEffect(() => {
    if (value !== "1") {
      firedFor.current = null;
      return;
    }
    if (firedFor.current === "1") return;
    firedFor.current = "1";
    ref.current();
    // Drop only this key, preserving anything else in the query, so a refresh
    // doesn't replay it and Back doesn't reopen a dismissed sheet.
    const rest = new URLSearchParams(searchParams.toString());
    rest.delete(key);
    const query = rest.toString();
    router.replace(query ? `?${query}` : "?", { scroll: false });
  }, [key, router, searchParams, value]);
}

/**
 * Same as `useCreateShortcut`, but for create sheets on *another* route.
 *
 * The hub's quick-action pills link to e.g. `/tasks?create=1` rather than
 * holding that page's form state. This fires `handler` once on arrival and
 * then strips the param, so a refresh doesn't reopen a blank form and the
 * back button doesn't replay it.
 */
export function usePendingCreate(handler: () => void) {
  usePendingParam("create", handler);
}

/**
 * Reopen a completed background learning-plan job after the notification sends
 * the learner back to the tracks page. The query parameter makes this reliable
 * across a client navigation, even if the page component remounts.
 */
export function usePendingTrackPlanResume(handler: () => void) {
  usePendingParam("resume", handler);
}
