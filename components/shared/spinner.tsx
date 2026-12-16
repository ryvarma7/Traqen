import { cn } from "@/lib/utils";

/** A compact monochrome spinner for pending actions inside controls. */
export function Spinner({ className }: { className?: string }) {
  return (
    <span
      aria-hidden="true"
      className={cn("spinner h-3.5 w-3.5", className)}
    />
  );
}
