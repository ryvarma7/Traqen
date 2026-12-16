import { PageTransition } from "@/components/shell/page-transition";
import { Skeleton } from "@/components/shared/skeleton";

/** Notes skeleton — masonry-style card grid matching NoteGrid. */
export default function NotesLoading() {
  return (
    <PageTransition>
      <div
        className="relative pb-24 md:pb-28"
        aria-busy="true"
        aria-label="Loading notes"
      >
        <div className="columns-1 gap-3.5 sm:columns-2 lg:columns-3">
          {[0, 1, 2, 3, 4, 5].map((card) => (
            <div
              key={card}
              className="mb-3.5 break-inside-avoid rounded-card glass-tile p-4"
            >
              <div className="flex items-center justify-between">
                <Skeleton className="h-3 w-16" />
                <Skeleton className="h-3 w-12" />
              </div>
              <Skeleton className="mt-3 h-4 w-4/5" />
              <Skeleton className="mt-2.5 h-3 w-full" />
              <Skeleton className="mt-1.5 h-3 w-full" />
              <Skeleton className="mt-1.5 h-3 w-2/3" />
            </div>
          ))}
        </div>
      </div>
    </PageTransition>
  );
}
