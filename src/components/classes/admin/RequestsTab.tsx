import { Skeleton } from "@/components/ui/skeleton";
import { formatSpan, localTimeZone } from "../classTimes";
import { QueryError } from "../QueryError";
import { spanOf } from "../useClasses";
import { AnswerRequestForm } from "./AnswerRequestForm";
import { useManagedClasses } from "./useManageClasses";

export function RequestsTab() {
  const classes = useManagedClasses();

  if (classes.isPending) {
    return <Skeleton className="h-48 w-full rounded-2xl" role="status" aria-label="Loading requests" />;
  }
  if (!classes.data) {
    return <QueryError message="The requests could not be loaded." onRetry={() => void classes.refetch()} />;
  }

  const requests = classes.data.filter((row) => row.status === "pending");
  if (requests.length === 0) {
    return <p className="text-sm font-medium text-slate-700">No requests are waiting for an answer.</p>;
  }

  return (
    <div className="space-y-4">
      <p className="text-sm font-medium text-slate-600">Times are in your local time ({localTimeZone()}).</p>
      <ul className="space-y-4">
        {requests.map((request) => (
          <li key={request.id} className="grid gap-6 rounded-[2rem] border border-slate-200 p-5 lg:grid-cols-2">
            <div className="min-w-0 space-y-2 text-sm text-slate-700">
              <h3 className="break-words text-lg font-black text-slate-900">{request.topic}</h3>
              <p className="break-words font-bold text-slate-900">{request.studentName}</p>
              <p>{formatSpan(spanOf(request))}</p>
              {request.notes && <p className="whitespace-pre-wrap break-words">{request.notes}</p>}
            </div>
            <AnswerRequestForm request={request} />
          </li>
        ))}
      </ul>
    </div>
  );
}
