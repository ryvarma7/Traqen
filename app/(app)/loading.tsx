import { PageTransition } from "@/components/shell/page-transition";
import { Skeleton } from "@/components/shared/skeleton";

/** Hub skeleton — mirrors the greeting, attention row, hero, panels, tracks,
 *  timeline and notes carousel so the layout doesn't jump when data lands. */
export default function HubLoading() {
  return (
    <PageTransition>
      <div className="space-y-4" aria-busy="true" aria-label="Loading dashboard">
        {/* Greeting */}
        <div className="px-1">
          <Skeleton className="h-7 w-56 md:h-8" />
          <Skeleton className="mt-2 h-4 w-40" />
        </div>

        {/* Attention strip */}
        <div className="panel flex items-center gap-3 px-4 py-3.5 md:px-5">
          <Skeleton className="h-8 w-8 shrink-0 rounded-full" />
          <div className="min-w-0 flex-1 space-y-1.5">
            <Skeleton className="h-3.5 w-36" />
            <Skeleton className="h-3 w-52 max-w-full" />
          </div>
        </div>

        {/* Tracks hero */}
        <div className="panel p-4 md:p-5">
          <Skeleton className="h-3 w-24" />
          <Skeleton className="mt-3 h-6 w-2/3" />
          <Skeleton className="mt-3 h-10 w-36 rounded-field" />
        </div>

        {/* Two-column panels */}
        <div className="grid grid-cols-[minmax(0,1fr)] gap-x-4 md:grid-cols-2 md:items-start">
          {[0, 1].map((i) => (
            <div key={i} className="panel mb-4 px-4 pt-4 md:px-5">
              <div className="flex items-center justify-between">
                <Skeleton className="h-4 w-24" />
                <Skeleton className="h-5 w-10 rounded-full" />
              </div>
              <div className="mt-3 divide-y divide-white/[0.06]">
                {[0, 1, 2, 3].map((row) => (
                  <div key={row} className="flex items-center gap-3 py-2.5">
                    <Skeleton className="h-[18px] w-[18px] shrink-0 rounded-full" />
                    <Skeleton className="h-4 flex-1" />
                    <Skeleton className="h-4 w-12 shrink-0 rounded-full" />
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>

        {/* Tracks panel */}
        <div className="panel mb-4 px-4 pt-4 md:px-5">
          <div className="flex items-center justify-between">
            <Skeleton className="h-4 w-28" />
            <Skeleton className="h-5 w-10 rounded-full" />
          </div>
          <div className="mt-3 space-y-3">
            {[0, 1].map((row) => (
              <div key={row} className="flex items-center gap-3">
                <Skeleton className="h-9 w-9 shrink-0 rounded-field" />
                <div className="min-w-0 flex-1 space-y-1.5">
                  <Skeleton className="h-4 w-1/2" />
                  <Skeleton className="h-1.5 w-full rounded-full" />
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Calendar timeline */}
        <div className="panel mb-4 px-4 pt-4 md:px-5">
          <div className="mb-4 flex items-center justify-between">
            <Skeleton className="h-4 w-24" />
            <Skeleton className="h-4 w-16" />
          </div>
          <div className="space-y-2.5">
            {[0, 1, 2].map((row) => (
              <div key={row} className="flex items-center gap-3">
                <Skeleton className="h-3 w-12 shrink-0" />
                <Skeleton className="h-4 flex-1" />
              </div>
            ))}
          </div>
        </div>

        {/* Notes carousel */}
        <div className="panel mb-4 overflow-hidden pb-4">
          <div className="flex items-center justify-between px-4 pt-4 md:px-5">
            <Skeleton className="h-4 w-20" />
            <Skeleton className="h-4 w-14" />
          </div>
          <div className="mt-3 flex gap-3 overflow-hidden px-4 md:px-5">
            {[0, 1, 2].map((card) => (
              <div key={card} className="w-64 shrink-0 rounded-card glass-tile p-4">
                <Skeleton className="h-3 w-20" />
                <Skeleton className="mt-2.5 h-4 w-4/5" />
                <Skeleton className="mt-3 h-3 w-full" />
                <Skeleton className="mt-1.5 h-3 w-2/3" />
              </div>
            ))}
          </div>
        </div>
      </div>
    </PageTransition>
  );
}
