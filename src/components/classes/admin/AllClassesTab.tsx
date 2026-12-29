import { useCallback, useMemo, useState } from "react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { formatSpan, localTimeZone, overlaps, type TimeSpan } from "../classTimes";
import { DIALOG_CLASS } from "../dialogClass";
import { LazyCalendarGrid } from "../LazyCalendarGrid";
import { QueryError } from "../QueryError";
import { spanOf } from "../useClasses";
import { AnswerRequestForm } from "./AnswerRequestForm";
import { ConfirmedClassForm } from "./ConfirmedClassForm";
import { useManagedClasses } from "./useManageClasses";

export function AllClassesTab() {
  const classes = useManagedClasses();
  const [range, setRange] = useState<TimeSpan | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const items = useMemo(
    () =>
      (classes.data ?? [])
        .map((row) => ({
          id: row.id,
          status: row.status,
          title: `${row.status === "pending" ? "Pending" : "Confirmed"}: ${row.studentName}, ${row.topic}`,
          ...spanOf(row),
        }))
        .filter((item) => range !== null && overlaps(item, range)),
    [classes.data, range],
  );

  const handleRangeChange = useCallback((next: TimeSpan) => {
    setRange((current) =>
      current?.start.getTime() === next.start.getTime() && current.end.getTime() === next.end.getTime()
        ? current
        : next,
    );
  }, []);

  const selected = classes.data?.find((row) => row.id === selectedId);
  const close = () => setSelectedId(null);

  return (
    <div className="space-y-4">
      <p className="text-sm font-medium text-slate-600">
        Choose a class to answer, change or cancel it. Times are in your local time ({localTimeZone()}).
      </p>
      {classes.isError && (
        <QueryError message="The classes could not be loaded." onRetry={() => void classes.refetch()} />
      )}
      <p role="status" className="text-sm font-medium text-slate-600">
        {classes.isPending ? "Loading..." : ""}
      </p>
      <LazyCalendarGrid items={items} onRangeChange={handleRangeChange} onItemClick={setSelectedId} />

      <Dialog open={selected !== undefined} onOpenChange={(open) => !open && close()}>
        <DialogContent className={DIALOG_CLASS}>
          {selected && (
            <>
              <DialogHeader className="pr-6 text-left">
                <DialogTitle className="break-words text-xl font-black leading-tight">{selected.topic}</DialogTitle>
                <DialogDescription className="break-words text-slate-700">
                  {selected.studentName}, {formatSpan(spanOf(selected))}
                </DialogDescription>
              </DialogHeader>
              {selected.notes && (
                <p className="whitespace-pre-wrap break-words text-sm text-slate-700">{selected.notes}</p>
              )}
              {selected.status === "pending" ? (
                <AnswerRequestForm key={selected.id} request={selected} onDone={close} />
              ) : (
                <ConfirmedClassForm key={selected.id} classRow={selected} onDone={close} />
              )}
            </>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
