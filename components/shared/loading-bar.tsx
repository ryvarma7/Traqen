import { cn } from "@/lib/utils";

/** A compact, monochrome indeterminate progress bar for loading states. Pass
 *  `top` to pin it to the viewport top for route navigation. */
export function LoadingBar({
  className,
  top,
}: {
  className?: string;
  top?: boolean;
}) {
  return (
    <span
      aria-hidden="true"
      className={cn("loading-bar h-1.5 w-32", top && "loading-bar-top", className)}
    />
  );
}
