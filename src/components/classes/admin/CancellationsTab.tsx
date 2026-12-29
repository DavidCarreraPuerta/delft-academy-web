import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import { formatSpan, localTimeZone } from "../classTimes";
import { QueryError } from "../QueryError";
import { spanOf, type ClassRow } from "../useClasses";
import { ChargeControl } from "./ChargeControl";
import { useCancelledClasses } from "./useManageClasses";

const CANCELLED_BY: Record<string, string> = { student: "Student", admin: "Admin" };

const chargeLabel = (row: ClassRow) => {
  if (!row.late_cancellation) return "No charge";
  return row.charge_waived ? "No charge (justified reason)" : "Charged (late cancellation)";
};

/** Cancelled classes and whether they are charged. */
export function CancellationsTab() {
  const classes = useCancelledClasses();

  if (classes.isPending) {
    return <Skeleton className="h-48 w-full rounded-2xl" role="status" aria-label="Loading cancellations" />;
  }
  if (!classes.data) {
    return <QueryError message="The cancellations could not be loaded." onRetry={() => void classes.refetch()} />;
  }
  if (classes.data.length === 0) {
    return <p className="text-sm font-medium text-slate-700">No cancelled classes in the last 90 days or ahead.</p>;
  }

  return (
    <div className="space-y-4">
      <p className="text-sm font-medium text-slate-600">
        Cancelled classes and withdrawn requests, from 90 days ago onwards. Late cancellations are charged unless you
        mark a justified reason. Times are in your local time ({localTimeZone()}).
      </p>
      <ul className="space-y-3">
        {classes.data.map((row) => (
          <li key={row.id} className="space-y-3 rounded-2xl border border-slate-200 p-4 text-sm text-slate-700">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
              <div className="min-w-0 space-y-1">
                <h3 className="break-words text-base font-black text-slate-900">{row.topic}</h3>
                <p className="break-words font-bold text-slate-900">{row.studentName}</p>
                <p>{formatSpan(spanOf(row))}</p>
                <p>Cancelled by: {CANCELLED_BY[row.cancelled_by ?? ""] ?? "Unknown"}</p>
              </div>
              <p
                className={cn(
                  "shrink-0 self-start rounded-xl border-2 px-3 py-1 font-bold text-slate-900",
                  row.late_cancellation && !row.charge_waived
                    ? "border-orange-600 bg-orange-50"
                    : "border-slate-300 bg-white",
                )}
              >
                {chargeLabel(row)}
              </p>
            </div>
            {row.late_cancellation && <ChargeControl classRow={row} />}
          </li>
        ))}
      </ul>
    </div>
  );
}
