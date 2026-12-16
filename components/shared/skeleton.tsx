import { cn } from "@/lib/utils";

/** A low-contrast placeholder block used by route loading skeletons. */
export function Skeleton({ className }: { className?: string }) {
  return <div aria-hidden="true" className={cn("skeleton", className)} />;
}
