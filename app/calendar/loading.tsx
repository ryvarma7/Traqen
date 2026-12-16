import { PageTransition } from "@/components/shell/page-transition";
import { Skeleton } from "@/components/shared/skeleton";

/** Calendar skeleton — month card with weekday headers, grid cells and the
 *  selected-day side panel, matching CalendarView. */
export default function CalendarLoading() {
  return (
    <PageTransition>
      <div
        className="glass-section rounded-card p-3 sm:p-4 md:p-5 lg:p-6"
        aria-busy="true"
        aria-label="Loading calendar"
      >
        <div className="mb-4 flex items-center justify-between gap-2 sm:mb-5">
          <Skeleton className="h-6 w-36 md:h-7" />
          <div className="flex items-center gap-1.5">
            <Skeleton className="h-11 w-11 rounded-field" />
            <Skeleton className="h-11 w-16 rounded-field" />
            <Skeleton className="h-11 w-11 rounded-field" />
          </div>
        </div>

        <div className="grid gap-4 md:grid-cols-[1fr_260px] md:gap-5 lg:grid-cols-[1fr_300px] lg:gap-6">
          <div>
            <div className="mb-1 grid grid-cols-7 gap-1">
              {Array.from({ length: 7 }, (_, i) => (
                <Skeleton key={i} className="mx-auto h-3 w-6" />
              ))}
            </div>
            <div className="grid grid-cols-7 gap-1">
              {Array.from({ length: 35 }, (_, i) => (
                <Skeleton key={i} className="h-14 rounded-field sm:h-16 md:h-20" />
              ))}
            </div>
          </div>

          <div className="space-y-3">
            <Skeleton className="h-5 w-32" />
            {[0, 1, 2].map((card) => (
              <div key={card} className="rounded-card glass-tile p-3.5">
                <Skeleton className="h-3 w-14" />
                <Skeleton className="mt-2 h-4 w-4/5" />
                <Skeleton className="mt-1.5 h-3 w-2/3" />
              </div>
            ))}
          </div>
        </div>
      </div>
    </PageTransition>
  );
}
