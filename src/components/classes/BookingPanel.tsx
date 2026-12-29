import { useMemo, useRef, useState } from "react";
import { addDays, startOfDay } from "date-fns";
import { Check } from "lucide-react";
import type { DayContentProps } from "react-day-picker";
import { Calendar } from "@/components/ui/calendar";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import {
  bookablePeriod,
  classSpan,
  dayKey,
  DURATIONS,
  formatDay,
  formatSpan,
  groupByDay,
  startLabel,
  startTimes,
  type Duration,
  type TimeSpan,
} from "./classTimes";
import { QueryError } from "./QueryError";
import { RequestClassDialog } from "./RequestClassDialog";
import { useNow, useOpenTimes } from "./useClasses";

/** Whole days that cover the bookable period; the database cuts off the rest. */
const DAYS_TO_LOAD = 58;

const FOCUS_RING =
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00a6d6] focus-visible:ring-offset-2";

// Replaces the default look, so that no two classes set the same property.
const CALENDAR_CLASSES = {
  months: "w-full",
  month: "w-full space-y-3",
  caption: "relative flex h-10 items-center justify-center",
  caption_label: "text-sm font-bold text-slate-900",
  nav_button: `inline-flex h-10 w-10 items-center justify-center rounded-lg border-2 border-slate-300 text-slate-900 hover:bg-slate-100 disabled:pointer-events-none disabled:opacity-40 ${FOCUS_RING}`,
  nav_button_previous: "absolute left-0 top-0",
  nav_button_next: "absolute right-0 top-0",
  head_cell: "flex-1 text-center text-xs font-bold text-slate-600",
  row: "flex w-full",
  cell: "min-w-0 flex-1 p-0.5",
  day: `relative inline-flex h-10 w-full items-center justify-center rounded-lg border-2 text-sm ${FOCUS_RING}`,
  day_selected: "border-slate-900 bg-slate-900 font-bold text-white",
  day_disabled: "pointer-events-none border-transparent text-slate-400",
  day_today: "underline underline-offset-4",
};
const OPEN_DAY = "border-cyan-700 bg-cyan-50 font-bold text-slate-900 hover:bg-cyan-100";

/** Shows the day number and gives screen readers the full date. */
function DayNumber({ date }: DayContentProps) {
  return (
    <>
      <span aria-hidden="true">{date.getDate()}</span>
      <span className="sr-only">{formatDay(date)}</span>
    </>
  );
}

/** Choosing a length, a day and a time, and requesting that class. */
export function BookingPanel() {
  const now = useNow();
  const today = startOfDay(now);
  const openTimes = useOpenTimes(today, addDays(today, DAYS_TO_LOAD));

  const [minutes, setMinutes] = useState<Duration>(60);
  const [chosenDay, setChosenDay] = useState("");
  const [browsedMonth, setBrowsedMonth] = useState<Date>();
  const [chosenStart, setChosenStart] = useState<Date | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [sent, setSent] = useState<TimeSpan | null>(null);

  const timeButtonRef = useRef<HTMLButtonElement | null>(null);
  const timesTitleRef = useRef<HTMLHeadingElement>(null);
  const sentRef = useRef<HTMLParagraphElement>(null);

  const startsByDay = useMemo(
    () => groupByDay(startTimes(openTimes.data ?? [], minutes)),
    [openTimes.data, minutes],
  );

  // The first available day, until the student chooses one that is open.
  const day = startsByDay.has(chosenDay) ? chosenDay : [...startsByDay.keys()][0];
  const starts = startsByDay.get(day) ?? [];
  const firstStart: Date | undefined = starts[0];

  const isChosen = (start: Date) => start.getTime() === chosenStart?.getTime();
  const isGone = chosenStart !== null && openTimes.data !== undefined && !starts.some(isChosen);
  // An open form keeps showing the time, with a message that it is gone.
  if (isGone && !formOpen) setChosenStart(null);

  const period = bookablePeriod(now);

  const focusAfterForm = (event: Event) => {
    event.preventDefault();
    // The time that opened the form may have disappeared.
    const timeButton = timeButtonRef.current?.isConnected ? timeButtonRef.current : null;
    (sentRef.current ?? timeButton ?? timesTitleRef.current)?.focus();
  };

  return (
    <div className="min-w-0 space-y-6">
      {sent && (
        <p
          ref={sentRef}
          tabIndex={-1}
          className={cn("rounded-2xl border-2 border-green-700 bg-green-50 p-4 text-sm text-slate-900", FOCUS_RING)}
        >
          <span className="font-bold">Request sent.</span> {formatSpan(sent)}. It is waiting for approval.
        </p>
      )}

      {openTimes.isError && (
        <QueryError message="The open times could not be loaded." onRetry={() => void openTimes.refetch()} />
      )}
      {openTimes.isPending && (
        <Skeleton className="h-96 w-full rounded-2xl" role="status" aria-label="Loading open times" />
      )}
      {openTimes.data?.length === 0 && (
        <p role="status" className="text-sm font-medium text-slate-700">
          There are no open times at the moment. Please check again later.
        </p>
      )}

      {openTimes.data?.length > 0 && (
        <>
          <fieldset className="min-w-0 max-w-sm">
            <legend className="mb-2 text-sm font-bold text-slate-900">Length</legend>
            <div className="grid grid-cols-3 gap-2">
              {DURATIONS.map((option) => (
                <label key={option} className="relative cursor-pointer">
                  <input
                    type="radio"
                    name="class-length"
                    className="peer sr-only"
                    value={option}
                    checked={minutes === option}
                    onChange={() => {
                      setMinutes(option);
                      setBrowsedMonth(undefined);
                    }}
                  />
                  <span className="flex h-11 items-center justify-center rounded-xl border-2 border-slate-300 text-sm font-bold text-slate-900 peer-checked:border-slate-900 peer-checked:bg-slate-900 peer-checked:text-white peer-focus-visible:ring-2 peer-focus-visible:ring-[#00a6d6] peer-focus-visible:ring-offset-2">
                    {option} min
                  </span>
                </label>
              ))}
            </div>
          </fieldset>

          {firstStart ? (
            <div className="grid gap-8 lg:grid-cols-[minmax(0,24rem)_minmax(0,1fr)]">
              <div className="min-w-0 max-w-sm space-y-3">
                <Calendar
                  mode="single"
                  required
                  selected={firstStart}
                  onSelect={(date) => {
                    if (!date) return;
                    setChosenDay(dayKey(date));
                    setChosenStart(null);
                    setBrowsedMonth(undefined);
                  }}
                  month={browsedMonth ?? firstStart}
                  onMonthChange={setBrowsedMonth}
                  fromDate={period.start}
                  toDate={period.end}
                  disabled={(date) => !startsByDay.has(dayKey(date))}
                  modifiers={{ open: (date) => dayKey(date) !== day && startsByDay.has(dayKey(date)) }}
                  modifiersClassNames={{ open: OPEN_DAY }}
                  weekStartsOn={1}
                  showOutsideDays={false}
                  className="p-0"
                  classNames={CALENDAR_CLASSES}
                  components={{ DayContent: DayNumber }}
                />
                <p className="text-sm text-slate-600">Days with a border have open times.</p>
              </div>

              <div className="min-w-0 space-y-3">
                <h3
                  ref={timesTitleRef}
                  id="class-times-title"
                  tabIndex={-1}
                  aria-live="polite"
                  className={cn("rounded text-lg font-black text-slate-900", FOCUS_RING)}
                >
                  {formatDay(firstStart)}
                </h3>
                <div
                  role="group"
                  aria-labelledby="class-times-title"
                  className="grid grid-cols-[repeat(auto-fill,minmax(5.5rem,1fr))] gap-2"
                >
                  {starts.map((start) => (
                    <button
                      key={start.getTime()}
                      type="button"
                      aria-pressed={isChosen(start)}
                      onClick={(event) => {
                        timeButtonRef.current = event.currentTarget;
                        setChosenStart(start);
                        // Stay on this day, also if an earlier one opens up.
                        setChosenDay(day);
                        setSent(null);
                        setFormOpen(true);
                      }}
                      className={cn(
                        "flex min-h-11 items-center justify-center gap-1 rounded-xl border-2 px-2 py-1 text-sm font-bold transition-colors",
                        isChosen(start)
                          ? "border-slate-900 bg-slate-900 text-white"
                          : "border-slate-300 bg-white text-slate-900 hover:border-slate-900",
                        FOCUS_RING,
                      )}
                    >
                      {isChosen(start) && <Check className="h-4 w-4 shrink-0" aria-hidden="true" />}
                      {startLabel(start, starts)}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          ) : (
            <p role="status" className="text-sm font-medium text-slate-700">
              There are no open times for {minutes} minutes at the moment. Please try a shorter class.
            </p>
          )}
        </>
      )}

      <RequestClassDialog
        open={formOpen}
        start={chosenStart}
        minutes={minutes}
        isGone={isGone}
        onClose={() => setFormOpen(false)}
        onSent={() => {
          setFormOpen(false);
          if (chosenStart) setSent(classSpan(chosenStart, minutes));
        }}
        onCloseAutoFocus={focusAfterForm}
      />
    </div>
  );
}
