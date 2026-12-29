import { useEffect, useRef, useState } from "react";
import { CalendarX, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { formatSpan } from "./classTimes";
import { readClosedNotices, saveClosedNotices } from "./closedNotices";
import { spanOf, useNow, type ClassRow } from "./useClasses";

const NOTICES = {
  cancelled: {
    label: "Cancelled classes",
    text: "Cancelled: this class will not take place",
    box: "border-red-200 bg-red-50",
    accent: "text-red-800",
  },
  declined: {
    label: "Declined requests",
    text: "Declined: this request was not accepted",
    box: "border-slate-300 bg-slate-50",
    accent: "text-slate-700",
  },
};
const STATUSES = ["cancelled", "declined"] as const;

const keyOf = (row: ClassRow) => `${row.id}:${row.status}`;

/** Upcoming classes that the admin cancelled or declined, in the order they are shown. */
const noticesFor = (classes: ClassRow[], now: Date) =>
  STATUSES.flatMap((status) =>
    classes.filter(
      (row) => row.status === status && row.cancelled_by !== "student" && new Date(row.starts_at) > now,
    ),
  );

interface ClassNoticesProps {
  /** Give the component this id as its key too, so that users never share its state. */
  userId: string;
  /** Only classes that really loaded: closed notices missing from them are forgotten. */
  classes: ClassRow[];
  /** The focus needs a new place once no notice is left. */
  onLastClosed: () => void;
}

/** Each notice goes away when the student closes it, or once the class time has passed. */
export function ClassNotices({ userId, classes, onLastClosed }: ClassNoticesProps) {
  const now = useNow();
  const [closed, setClosed] = useState(() => readClosedNotices(userId));
  const closeButtons = useRef(new Map<string, HTMLButtonElement>());

  useEffect(() => {
    const current = new Set(noticesFor(classes, new Date()).map(keyOf));
    const stored = readClosedNotices(userId);
    const kept = stored.filter((key) => current.has(key));
    if (kept.length < stored.length) saveClosedNotices(userId, kept);
  }, [userId, classes]);

  const notices = noticesFor(classes, now).filter((row) => !closed.includes(keyOf(row)));

  const close = (key: string) => {
    const index = notices.findIndex((row) => keyOf(row) === key);
    const neighbour = notices[index + 1] ?? notices[index - 1];
    if (neighbour) closeButtons.current.get(keyOf(neighbour))?.focus();
    else onLastClosed();

    setClosed((keys) => [...keys, key]);
    // Read again, to keep what was closed in another tab.
    saveClosedNotices(userId, [...new Set([...readClosedNotices(userId), key])]);
  };

  return (
    <>
      {STATUSES.map((status) => {
        const rows = notices.filter((row) => row.status === status);
        if (rows.length === 0) return null;
        const { label, text, box, accent } = NOTICES[status];
        return (
          <section key={status} aria-label={label}>
            <ul className="space-y-3">
              {rows.map((row) => (
                <li
                  key={row.id}
                  className={cn("flex items-start gap-4 rounded-[2rem] border-2 p-6 text-sm text-slate-900", box)}
                >
                  <CalendarX className={cn("h-8 w-8 shrink-0", accent)} aria-hidden="true" />
                  <div className="min-w-0 flex-1 space-y-1">
                    <p className={cn("font-bold", accent)}>{text}</p>
                    <p className="break-words text-lg font-black">{row.topic}</p>
                    <p className="font-medium">{formatSpan(spanOf(row))}</p>
                    {row.reply && (
                      <p className="whitespace-pre-wrap break-words">
                        <span className="font-bold">Message from your tutor:</span> {row.reply}
                      </p>
                    )}
                  </div>
                  <button
                    type="button"
                    ref={(button) => {
                      if (button) closeButtons.current.set(keyOf(row), button);
                      else closeButtons.current.delete(keyOf(row));
                    }}
                    onClick={() => close(keyOf(row))}
                    aria-label={`Close notice: ${row.topic}`}
                    className={cn(
                      "-mr-3 -mt-3 flex h-11 w-11 shrink-0 items-center justify-center rounded-full hover:bg-black/10",
                      "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-900 focus-visible:ring-offset-2",
                      accent,
                    )}
                  >
                    <X className="h-5 w-5" aria-hidden="true" />
                  </button>
                </li>
              ))}
            </ul>
          </section>
        );
      })}
    </>
  );
}
