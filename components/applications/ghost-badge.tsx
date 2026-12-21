import { cn } from "@/lib/utils";

/** Amber semantic pill flagging an application that has gone quiet without a
 *  scheduled follow-up. Mono/tabular so the day count lines up in lists. */
export function GhostBadge({
  days,
  className,
}: {
  /** Whole days since applied; null renders the generic label. */
  days: number | null;
  className?: string;
}) {
  const label = days === null ? "Needs follow-up" : `Stale · ${days}d`;
  return (
    <span
      title="No follow-up scheduled yet"
      className={cn(
        "inline-flex items-center whitespace-nowrap rounded-full border border-warning-border/70 bg-warning-soft/80 px-2 py-0.5 font-mono text-2xs font-medium tabular-nums text-warning backdrop-blur-sm",
        className
      )}
    >
      {label}
    </span>
  );
}
