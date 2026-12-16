import { PageTransition } from "@/components/shell/page-transition";
import { Skeleton } from "@/components/shared/skeleton";

/** Tracks skeleton — filter/sort row plus track card grid matching TracksView. */
export default function TracksLoading() {
  return (
    <PageTransition>
      <div
        className="relative pb-24 md:pb-28"
        aria-busy="true"
        aria-label="Loading learning tracks"
      >
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <Skeleton className="h-10 w-44 rounded-field" />
          <Skeleton className="h-10 w-56 rounded-field" />
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {[0, 1, 2, 3].map((card) => (
            <div key={card} className="rounded-card glass-tile p-5 pb-11">
              <div className="flex items-start justify-between gap-3">
                <Skeleton className="h-5 w-3/5" />
                <Skeleton className="h-5 w-20 rounded-full" />
              </div>
              <Skeleton className="mt-3 h-3 w-full" />
              <Skeleton className="mt-1.5 h-3 w-4/5" />
              <Skeleton className="mt-5 h-2 w-full rounded-full" />
              <div className="mt-3 flex items-center justify-between">
                <Skeleton className="h-3 w-16" />
                <Skeleton className="h-3 w-12" />
              </div>
            </div>
          ))}
        </div>
      </div>
    </PageTransition>
  );
}
