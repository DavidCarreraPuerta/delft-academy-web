import { lazy, Suspense } from "react";
import { LoadErrorBoundary } from "@/components/LoadErrorBoundary";
import { Skeleton } from "@/components/ui/skeleton";
import type { CalendarGridProps } from "./CalendarGrid";

const CalendarGrid = lazy(() => import("./CalendarGrid"));

/** The calendar in its own chunk: if it fails to load, the rest of the page keeps working. */
export function LazyCalendarGrid(props: CalendarGridProps) {
  return (
    <LoadErrorBoundary message="The calendar could not be loaded. Please reload the page.">
      <Suspense fallback={<Skeleton className="h-96 w-full rounded-2xl" aria-label="Loading calendar" />}>
        <CalendarGrid {...props} />
      </Suspense>
    </LoadErrorBoundary>
  );
}
