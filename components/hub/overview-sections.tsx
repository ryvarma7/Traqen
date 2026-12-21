"use client";

import * as React from "react";
import { useOverview } from "@/components/hub/overview-context";
import { buildOverviewRows } from "@/lib/overview";

/**
 * Renders the hub sections in the user's saved order, visibility and width.
 * Reads the shared overview state so toggling in the Customize modal updates
 * the dashboard immediately.
 *
 * A half-width section is wrapped in the two-column grid even when unpaired:
 * on md+ it then occupies one column (half width), on phones it stacks full
 * width. Two adjacent half-width sections share one row.
 */
export function OverviewSections({
  sections,
}: {
  sections: Record<string, React.ReactNode>;
}) {
  const { order, hidden, half } = useOverview();
  const halfSet = new Set<string>(half);
  const rows = buildOverviewRows(order, Array.from(hidden), Array.from(half));

  return (
    <>
      {rows.map((row) => {
        const keys = row.filter((key) => key in sections);
        if (keys.length === 0) return null;

        const useGrid = keys.length === 2 || halfSet.has(keys[0]);
        if (!useGrid) {
          return <React.Fragment key={keys[0]}>{sections[keys[0]]}</React.Fragment>;
        }

        return (
          <div
            key={row.join("-")}
            className="grid grid-cols-[minmax(0,1fr)] gap-x-4 gap-y-0 md:grid-cols-2 md:items-start"
          >
            {keys.map((key) => (
              <React.Fragment key={key}>{sections[key]}</React.Fragment>
            ))}
          </div>
        );
      })}
    </>
  );
}
