import { PageTransition } from "@/components/shell/page-transition";
import { Skeleton } from "@/components/shared/skeleton";

/** Applications skeleton — tab bar, status filter, and table rows matching
 *  ApplicationsView. */
export default function ApplicationsLoading() {
  return (
    <PageTransition>
      <div
        className="relative pb-24 md:pb-28"
        aria-busy="true"
        aria-label="Loading applications"
      >
        <div className="mb-5 flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
          <Skeleton className="h-10 w-full rounded-field md:w-64" />
          <Skeleton className="h-10 w-full rounded-field md:w-44" />
        </div>

        <div className="overflow-hidden rounded-card glass-section">
          <div className="flex items-center gap-4 border-b border-border px-4 py-3.5 md:px-5">
            <Skeleton className="h-3 w-24" />
            <Skeleton className="hidden h-3 w-20 md:block" />
            <Skeleton className="hidden h-3 w-16 md:block" />
            <Skeleton className="ml-auto h-3 w-16" />
          </div>
          {[0, 1, 2, 3, 4].map((row) => (
            <div
              key={row}
              className="flex items-center gap-4 border-b border-border px-4 py-4 last:border-b-0 md:px-5"
            >
              <div className="min-w-0 flex-1 space-y-1.5">
                <Skeleton className="h-4 w-2/5" />
                <Skeleton className="h-3 w-1/4" />
              </div>
              <Skeleton className="hidden h-5 w-20 rounded-full md:block" />
              <Skeleton className="hidden h-4 w-16 md:block" />
              <Skeleton className="h-5 w-16 rounded-full" />
            </div>
          ))}
        </div>
      </div>
    </PageTransition>
  );
}
