"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { saveOverviewPreferences } from "@/lib/actions/overview";
import { haptics } from "@/lib/haptics";
import {
  OVERVIEW_SECTION_KEYS,
  sanitizeOverviewHalf,
  sanitizeOverviewOrder,
  type OverviewSectionKey,
} from "@/lib/overview";

type OverviewState = {
  order: OverviewSectionKey[];
  hidden: Set<OverviewSectionKey>;
  half: Set<OverviewSectionKey>;
};

type OverviewContextValue = OverviewState & {
  open: boolean;
  setOpen: (open: boolean) => void;
  toggleSection: (key: OverviewSectionKey) => void;
  toggleHalf: (key: OverviewSectionKey) => void;
  moveSection: (index: number, delta: -1 | 1) => void;
};

const OverviewContext = React.createContext<OverviewContextValue | null>(null);

export function useOverview(): OverviewContextValue {
  const value = React.useContext(OverviewContext);
  if (!value) throw new Error("useOverview must be used inside OverviewProvider");
  return value;
}

function isSectionKey(value: string): value is OverviewSectionKey {
  return (OVERVIEW_SECTION_KEYS as readonly string[]).includes(value);
}

function stateFromProps(
  order: string[],
  hidden: string[],
  half: string[]
): OverviewState {
  return {
    order: sanitizeOverviewOrder(order) as OverviewSectionKey[],
    hidden: new Set(hidden.filter(isSectionKey)),
    half: new Set(sanitizeOverviewHalf(half).filter(isSectionKey)),
  };
}

/**
 * Shared overview layout state. The hub's section order, visibility and
 * half/full width live here rather than in the server page, so every toggle in
 * the Customize modal re-renders the dashboard immediately instead of waiting
 * on a server refresh. Saves are queued in order; a failed save rolls back to
 * the last confirmed layout.
 */
export function OverviewProvider({
  initialOrder,
  initialHidden,
  initialHalf,
  children,
}: {
  initialOrder: string[];
  initialHidden: string[];
  initialHalf: string[];
  children: React.ReactNode;
}) {
  const router = useRouter();
  const [open, setOpen] = React.useState(false);
  const [state, setState] = React.useState<OverviewState>(() =>
    stateFromProps(initialOrder, initialHidden, initialHalf)
  );

  const savedRef = React.useRef<OverviewState>(state);
  const chainRef = React.useRef<Promise<void>>(Promise.resolve());
  const pendingRef = React.useRef(0);
  const revisionRef = React.useRef(0);

  // Adopt server-confirmed props (initial load, refresh) unless a save is
  // still in flight — otherwise the refresh would briefly snap the UI back.
  React.useEffect(() => {
    if (pendingRef.current > 0) return;
    const next = stateFromProps(initialOrder, initialHidden, initialHalf);
    savedRef.current = next;
    setState(next);
  }, [initialOrder, initialHidden, initialHalf]);

  const persist = (next: OverviewState) => {
    const revision = ++revisionRef.current;
    pendingRef.current += 1;
    const payload = {
      hidden: OVERVIEW_SECTION_KEYS.filter((k) => next.hidden.has(k)),
      order: next.order,
      half: OVERVIEW_SECTION_KEYS.filter((k) => next.half.has(k)),
    };

    chainRef.current = chainRef.current.then(async () => {
      let result: { error?: string };
      try {
        result = await saveOverviewPreferences(payload);
      } catch {
        result = { error: "We couldn't save your overview layout. Please try again." };
      }
      pendingRef.current = Math.max(0, pendingRef.current - 1);

      if (result.error) {
        if (revision === revisionRef.current) {
          const reverted = savedRef.current;
          setState({
            order: [...reverted.order],
            hidden: new Set(reverted.hidden),
            half: new Set(reverted.half),
          });
          haptics.error();
          toast.error(result.error);
        }
        return;
      }

      savedRef.current = {
        order: [...payload.order] as OverviewSectionKey[],
        hidden: new Set(payload.hidden.filter(isSectionKey)),
        half: new Set(payload.half.filter(isSectionKey)),
      };
      if (revision === revisionRef.current) {
        toast.success("Overview saved", { id: "overview-save" });
        router.refresh();
      }
    });
  };

  const commit = (next: OverviewState) => {
    setState(next);
    persist(next);
  };

  const toggleSection = (key: OverviewSectionKey) => {
    haptics.tap();
    const hidden = new Set(state.hidden);
    if (hidden.has(key)) hidden.delete(key);
    else hidden.add(key);
    commit({ ...state, hidden });
  };

  const toggleHalf = (key: OverviewSectionKey) => {
    haptics.tap();
    const half = new Set(state.half);
    if (half.has(key)) half.delete(key);
    else half.add(key);
    commit({ ...state, half });
  };

  const moveSection = (index: number, delta: -1 | 1) => {
    const target = index + delta;
    if (target < 0 || target >= state.order.length) return;
    haptics.tap();
    const order = [...state.order];
    [order[index], order[target]] = [order[target], order[index]];
    commit({ ...state, order });
  };

  const value = React.useMemo<OverviewContextValue>(
    () => ({
      ...state,
      open,
      setOpen,
      toggleSection,
      toggleHalf,
      moveSection,
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [state, open]
  );

  return <OverviewContext.Provider value={value}>{children}</OverviewContext.Provider>;
}
