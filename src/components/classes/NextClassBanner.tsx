import { formatDistance } from "date-fns";
import { CalendarClock } from "lucide-react";
import { cn } from "@/lib/utils";
import { formatSpan, isWithin24Hours } from "./classTimes";
import { MeetingLink } from "./MeetingLink";
import { spanOf, useNow, type ClassRow } from "./useClasses";

/** Shows the next confirmed class. `classes` must be sorted by start time. */
export function NextClassBanner({ classes }: { classes: ClassRow[] }) {
  const now = useNow();
  const next = classes.find((row) => row.status === "confirmed" && new Date(row.ends_at) > now);
  if (!next) return null;

  const span = spanOf(next);
  const soon = isWithin24Hours(span.start, now);
  const timing =
    span.start <= now ? "Happening now" : `Starts ${formatDistance(span.start, now, { addSuffix: true })}`;

  return (
    <section
      aria-label="Next class"
      className={cn(
        "flex flex-col gap-4 rounded-[2rem] border-2 p-6 sm:flex-row sm:items-center",
        soon ? "border-orange-500 bg-slate-900 text-white" : "border-slate-100 bg-slate-50 text-slate-900",
      )}
    >
      <CalendarClock
        className={cn("h-8 w-8 shrink-0", soon ? "text-orange-500" : "text-[#00a6d6]")}
        aria-hidden="true"
      />
      <div className="min-w-0 flex-1">
        <p className="text-sm font-bold">Next class: {timing}</p>
        <p className="break-words text-lg font-black">{next.topic}</p>
        <p className="text-sm font-medium">{formatSpan(span)}</p>
      </div>
      {next.meeting_link ? (
        <MeetingLink href={next.meeting_link} />
      ) : (
        <p className="text-sm font-medium">The meeting link will appear here.</p>
      )}
    </section>
  );
}
