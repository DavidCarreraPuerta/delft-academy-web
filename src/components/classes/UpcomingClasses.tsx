import { Button } from "@/components/ui/button";
import { formatSpan } from "./classTimes";
import { MeetingLink } from "./MeetingLink";
import { spanOf, STATUS_TEXT, useNow, type ClassRow } from "./useClasses";

interface UpcomingClassesProps {
  /** Must be sorted by start time. */
  classes: ClassRow[];
  onOpen: (id: string, button: HTMLButtonElement) => void;
}

/** Pending and confirmed classes that have not ended yet. */
export function UpcomingClasses({ classes, onOpen }: UpcomingClassesProps) {
  const now = useNow();
  const upcoming = classes.filter(
    (row) => (row.status === "pending" || row.status === "confirmed") && new Date(row.ends_at) > now,
  );

  return (
    <section aria-labelledby="upcoming-classes-title" className="space-y-3">
      <h3 id="upcoming-classes-title" className="text-lg font-black text-slate-900">
        Upcoming classes
      </h3>
      {upcoming.length === 0 ? (
        <p className="text-sm font-medium text-slate-600">You have no upcoming classes.</p>
      ) : (
        <ul className="space-y-3">
          {upcoming.map((row) => (
            <li
              key={row.id}
              className="flex flex-col gap-3 rounded-2xl border-2 border-slate-200 p-4 text-sm text-slate-900 sm:flex-row sm:items-center"
            >
              <div className="min-w-0 flex-1">
                <p className="break-words text-base font-black">{row.topic}</p>
                <p className="font-medium">{formatSpan(spanOf(row))}</p>
                <p className="font-bold">{STATUS_TEXT[row.status]}</p>
              </div>
              <div className="flex flex-wrap gap-2">
                {row.status === "confirmed" && row.meeting_link && <MeetingLink href={row.meeting_link} />}
                <Button
                  variant="navy"
                  aria-label={`Details: ${row.topic}`}
                  onClick={(event) => onOpen(row.id, event.currentTarget)}
                >
                  Details
                </Button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
