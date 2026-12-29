import { AlertTriangle } from "lucide-react";
import { formatDay, formatTime } from "../classTimes";
import type { useServiceStatus } from "./useManageClasses";

/** The services run every minute, so a longer silence means they have stopped. */
const STALE_AFTER = 10 * 60_000;

const formatMoment = (value: string) => {
  const date = new Date(value);
  return `${formatDay(date)}, ${formatTime(date)}`;
};

interface ServiceStatusProps {
  name: string;
  query: ReturnType<typeof useServiceStatus>;
  copy: {
    notSetUp: string;
    working: (lastRun: string) => string;
    warning: string;
    lastWorked: (lastSuccess: string) => string;
    neverWorked: string;
  };
}

/** One line saying whether a background service works, or a warning with the details. */
export function ServiceStatus({ name, query, copy }: ServiceStatusProps) {
  const { data: status, dataUpdatedAt, isPending } = query;

  if (isPending) return <p className="text-sm font-medium text-slate-600">{`${name}: checking...`}</p>;

  // Also when the status can't be read, for example because the table does not exist yet.
  if (!status || (!status.last_run_at && !status.last_error)) {
    return <p className="text-sm font-medium text-slate-600">{`${name}: ${copy.notSetUp}`}</p>;
  }

  const { last_run_at: lastRun, last_success_at: lastSuccess, last_error: lastError } = status;
  // Compared with the moment of loading: in a background tab the data itself gets old.
  const isStale = !lastRun || dataUpdatedAt - new Date(lastRun).getTime() > STALE_AFTER;

  if (!lastError && !isStale) {
    return (
      <p className="text-sm font-medium text-slate-600">
        {`${name}: ${copy.working(formatMoment(lastSuccess ?? lastRun))}`}
      </p>
    );
  }

  return (
    <div className="flex items-start gap-3 rounded-2xl border border-orange-200 bg-orange-50 p-4 text-sm font-medium text-orange-900">
      <AlertTriangle className="h-5 w-5 shrink-0" aria-hidden="true" />
      <div className="min-w-0 space-y-1">
        <p role="alert">
          {`Warning: ${copy.warning} `}
          {lastSuccess ? copy.lastWorked(formatMoment(lastSuccess)) : copy.neverWorked}
        </p>
        {lastError && (
          <details>
            <summary className="cursor-pointer font-bold">Error details</summary>
            <p className="mt-1 break-words">{lastError}</p>
          </details>
        )}
      </div>
    </div>
  );
}
