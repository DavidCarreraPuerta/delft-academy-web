import { format, isSameDay } from "date-fns";

export const DURATIONS = [60, 90, 120] as const;
export type Duration = (typeof DURATIONS)[number];

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const QUARTER = 15 * MINUTE;
const HALF_HOUR = 30 * MINUTE;
const SHORTEST_CLASS = DURATIONS[0] * MINUTE;

export interface TimeSpan {
  start: Date;
  end: Date;
}

export const overlaps = (a: TimeSpan, b: TimeSpan) => a.start < b.end && a.end > b.start;

/**
 * Trims an open window to quarter hours, because classes must start on one.
 * Returns null when no class fits in what is left.
 */
export function toBookableWindow(startsAt: string, endsAt: string): TimeSpan | null {
  const start = Math.ceil(new Date(startsAt).getTime() / QUARTER) * QUARTER;
  const end = Math.floor(new Date(endsAt).getTime() / QUARTER) * QUARTER;
  return end - start >= SHORTEST_CLASS ? { start: new Date(start), end: new Date(end) } : null;
}

/** Classes can be booked from 24 hours to 8 weeks ahead, as in get_open_times. */
export const bookablePeriod = (now: Date): TimeSpan => ({
  start: new Date(now.getTime() + 24 * HOUR),
  end: new Date(now.getTime() + 56 * 24 * HOUR),
});

export const classSpan = (start: Date, minutes: Duration): TimeSpan => ({
  start,
  end: new Date(start.getTime() + minutes * MINUTE),
});

/** Minutes from local time to UTC, as Date.getTimezoneOffset gives them. Tests pass other zones. */
type UtcOffset = (date: Date) => number;
const browserOffset: UtcOffset = (date) => date.getTimezoneOffset();

/** The local date and time, written as if it were UTC. */
const localClock = (date: Date, offset: UtcOffset) =>
  new Date(date.getTime() - offset(date) * MINUTE);

/** The local day, for example "2027-01-11". */
export const dayKey = (date: Date, offset = browserOffset) =>
  localClock(date, offset).toISOString().slice(0, 10);

/**
 * Start times that leave room for the whole class: every :00 and :30 local
 * time or, in a window without any, the earliest quarter of an hour.
 * Windows must come from toBookableWindow.
 */
export function startTimes(windows: TimeSpan[], minutes: Duration, offset = browserOffset): Date[] {
  return windows.flatMap(({ start, end }) => {
    const fitting: Date[] = [];
    for (let t = start.getTime(); t + minutes * MINUTE <= end.getTime(); t += QUARTER) {
      fitting.push(new Date(t));
    }
    const halfHours = fitting.filter((time) => localClock(time, offset).getTime() % HALF_HOUR === 0);
    return halfHours.length > 0 ? halfHours : fitting.slice(0, 1);
  });
}

/** Groups sorted start times by local day, in the same order. */
export function groupByDay(starts: Date[], offset = browserOffset): Map<string, Date[]> {
  const days = new Map<string, Date[]>();
  for (const start of starts) {
    const key = dayKey(start, offset);
    const day = days.get(key);
    if (day) day.push(start);
    else days.set(key, [start]);
  }
  return days;
}

/** The local time of a start. When the clock goes back, a time can occur twice on one day. */
export function startLabel(start: Date, startsOfDay: Date[], offset = browserOffset): string {
  const time = (date: Date) => localClock(date, offset).toISOString().slice(11, 16);
  const twin = startsOfDay.find(
    (other) => other.getTime() !== start.getTime() && time(other) === time(start),
  );
  if (!twin) return time(start);
  return `${time(start)} (${start < twin ? "before" : "after"} the clock change)`;
}

/** Hours to show so that nothing is clipped, in the browser's time zone. */
export function visibleHours(spans: TimeSpan[]): { min: string; max: string } {
  if (spans.length === 0) return { min: "08:00:00", max: "22:00:00" };

  let min = 24;
  let max = 0;
  for (const { start, end } of spans) {
    const lastMoment = new Date(end.getTime() - 1);
    if (!isSameDay(start, lastMoment)) return { min: "00:00:00", max: "24:00:00" };
    min = Math.min(min, start.getHours());
    max = Math.max(max, lastMoment.getHours() + 1);
  }
  const toTime = (hour: number) => `${String(hour).padStart(2, "0")}:00:00`;
  return { min: toTime(Math.max(0, min - 1)), max: toTime(Math.min(24, max + 1)) };
}

/** Shown to students before they request a class. */
export const CANCELLATION_POLICY =
  "Free cancellation up to 24 hours before the class. After that, the class is charged in full. If you are ill or have an emergency, contact us.";

export const isWithin24Hours =(start: Date, now: Date) =>
  start.getTime() - now.getTime() <= 24 * HOUR;

export const formatDay = (date: Date) => format(date, "EEEE d MMMM");
export const formatTime = (date: Date) => format(date, "HH:mm");

export function formatSpan({ start, end }: TimeSpan) {
  const sameDay = isSameDay(start, new Date(end.getTime() - 1));
  return `${formatDay(start)}, ${formatTime(start)} - ${sameDay ? "" : `${formatDay(end)}, `}${formatTime(end)}`;
}

export const localTimeZone = () =>
  Intl.DateTimeFormat().resolvedOptions().timeZone.replace(/_/g, " ");
