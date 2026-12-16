import { PageTransition } from "@/components/shell/page-transition";
import { Skeleton } from "@/components/shared/skeleton";

/** Tasks skeleton — sort bar plus three kanban columns on desktop, stacked
 *  accordion cards on mobile, matching TasksView. */
export default function TasksLoading() {
  return (
    <PageTransition>
      <div className="relative pb-24 md:pb-28" aria-busy="true" aria-label="Loading tasks">
        {/* Sort controls */}
        <div className="mb-3 flex items-center justify-end gap-2">
          <Skeleton className="h-3 w-8" />
          <Skeleton className="h-9 w-48 rounded-field" />
          <Skeleton className="h-9 w-9 rounded-field" />
        </div>

        {/* Desktop kanban */}
        <div className="hidden gap-4 md:grid md:grid-cols-3">
          {[0, 1, 2].map((col) => (
            <section key={col} className="flex flex-col">
              <div className="mb-2 flex items-center justify-between px-1">
                <Skeleton className="h-3.5 w-16" />
                <Skeleton className="h-5 w-7 rounded-full" />
              </div>
              <div className="space-y-2.5">
                {[0, 1, 2].map((card) => (
                  <div key={card} className="rounded-card glass-tile p-3.5">
                    <Skeleton className="h-4 w-4/5" />
                    <Skeleton className="mt-2 h-3 w-full" />
                    <div className="mt-3 flex gap-1.5">
                      <Skeleton className="h-5 w-16 rounded-full" />
                      <Skeleton className="h-5 w-20 rounded-full" />
                    </div>
                  </div>
                ))}
              </div>
            </section>
          ))}
        </div>

        {/* Mobile accordion */}
        <div className="space-y-3 md:hidden">
          {[0, 1, 2].map((section) => (
            <div
              key={section}
              className="flex min-h-12 items-center justify-between rounded-card glass-section px-4 py-3"
            >
              <Skeleton className="h-4 w-24" />
              <Skeleton className="h-5 w-7 rounded-full" />
            </div>
          ))}
        </div>
      </div>
    </PageTransition>
  );
}
