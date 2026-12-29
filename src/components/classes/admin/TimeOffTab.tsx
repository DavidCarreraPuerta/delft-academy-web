import { useState, type FormEvent } from "react";
import { Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { formatSpan, localTimeZone, overlaps, type TimeSpan } from "../classTimes";
import { QueryError } from "../QueryError";
import { spanOf } from "../useClasses";
import {
  useAddTimeOff,
  useDeleteTimeOff,
  useManagedClasses,
  useTimeOff,
  type ManagedClass,
} from "./useManageClasses";

function ConflictWarning({ conflicts }: { conflicts: ManagedClass[] }) {
  if (conflicts.length === 0) return null;
  return (
    <div className="rounded-2xl bg-orange-50 p-3 text-sm font-medium text-orange-900">
      <p>
        Time off does not cancel classes. These stay in place until you answer or cancel them in the Requests or
        Calendar tab:
      </p>
      <ul className="mt-1 list-disc pl-5">
        {conflicts.map((row) => (
          <li key={row.id} className="break-words">
            {row.studentName}, {row.topic}, {formatSpan(spanOf(row))} ({row.status})
          </li>
        ))}
      </ul>
    </div>
  );
}

export function TimeOffTab() {
  const timeOff = useTimeOff();
  const classes = useManagedClasses();
  const addTimeOff = useAddTimeOff();
  const deleteTimeOff = useDeleteTimeOff();
  const [start, setStart] = useState("");
  const [end, setEnd] = useState("");
  const [reason, setReason] = useState("");

  const isComplete = start !== "" && end !== "";
  // datetime-local values have no offset, so Date reads them as local time.
  const draft: TimeSpan = { start: new Date(start), end: new Date(end) };
  const isValid = isComplete && draft.end > draft.start;

  const conflictsWith = (span: TimeSpan) => (classes.data ?? []).filter((row) => overlaps(spanOf(row), span));

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    if (!isValid) return;
    addTimeOff.mutate(
      {
        starts_at: draft.start.toISOString(),
        ends_at: draft.end.toISOString(),
        reason: reason.trim() || null,
      },
      {
        onSuccess: () => {
          setStart("");
          setEnd("");
          setReason("");
        },
      },
    );
  };

  return (
    <div className="space-y-8">
      <form onSubmit={handleSubmit} noValidate className="space-y-4">
        <p className="text-sm font-medium text-slate-600">
          Students can't request classes during time off. Times here are in your local time ({localTimeZone()}).
        </p>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4 lg:items-end">
          <div className="space-y-2">
            <Label htmlFor="off-start">From (your time)</Label>
            <Input
              id="off-start"
              type="datetime-local"
              value={start}
              onChange={(event) => setStart(event.target.value)}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="off-end">Until (your time)</Label>
            <Input
              id="off-end"
              type="datetime-local"
              value={end}
              onChange={(event) => setEnd(event.target.value)}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="off-reason">Reason (optional, only you see it)</Label>
            <Input
              id="off-reason"
              value={reason}
              maxLength={200}
              onChange={(event) => setReason(event.target.value)}
            />
          </div>
          <Button type="submit" variant="navy" disabled={!isValid || addTimeOff.isPending}>
            {addTimeOff.isPending ? "Adding..." : "Add time off"}
          </Button>
        </div>
        <div role="status" className="space-y-3">
          {isComplete && !isValid && (
            <p className="text-sm font-medium text-red-700">The end must be later than the start.</p>
          )}
          {isValid && <ConflictWarning conflicts={conflictsWith(draft)} />}
        </div>
      </form>

      {classes.isError && (
        <QueryError
          message="The classes could not be loaded, so overlaps with time off can't be checked."
          onRetry={() => void classes.refetch()}
        />
      )}

      {timeOff.isPending ? (
        <Skeleton className="h-32 w-full rounded-2xl" role="status" aria-label="Loading time off" />
      ) : !timeOff.data ? (
        <QueryError message="The time off could not be loaded." onRetry={() => void timeOff.refetch()} />
      ) : timeOff.data.length === 0 ? (
        <p className="text-sm font-medium text-slate-700">No time off planned.</p>
      ) : (
        <ul className="space-y-3">
          {timeOff.data.map((row) => {
            const span = spanOf(row);
            return (
              <li key={row.id} className="space-y-3 rounded-2xl border border-slate-200 p-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0 text-sm text-slate-700">
                    <p className="font-bold text-slate-900">{formatSpan(span)}</p>
                    {row.reason && <p className="break-words">{row.reason}</p>}
                  </div>
                  <Button
                    size="icon"
                    variant="ghost"
                    aria-label={`Delete time off ${formatSpan(span)}`}
                    disabled={deleteTimeOff.isPending}
                    onClick={() => deleteTimeOff.mutate(row.id)}
                  >
                    <Trash2 aria-hidden="true" />
                  </Button>
                </div>
                <ConflictWarning conflicts={conflictsWith(span)} />
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
