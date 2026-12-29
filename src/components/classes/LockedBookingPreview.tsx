import { Lock } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { DURATIONS } from "./classTimes";

const WEEKDAYS = ["Mo", "Tu", "We", "Th", "Fr", "Sa", "Su"];
const DAYS = Array.from({ length: 28 }, (_, index) => index + 1);
const TIMES = ["09:00", "10:00", "11:00", "12:00", "13:00", "14:00", "15:00", "16:00"];

const BOX = "flex items-center justify-center border-2 border-slate-300 text-sm font-bold";

interface LockedBookingPreviewProps {
  actionLabel: string;
  onAction: () => void;
}

/**
 * What visitors who are not enrolled see instead of the booking page.
 * The picture behind the message is made up: it loads nothing and has no controls.
 */
export function LockedBookingPreview({ actionLabel, onAction }: LockedBookingPreviewProps) {
  return (
    <section
      aria-labelledby="locked-booking-title"
      className="relative min-w-0 overflow-hidden rounded-[2rem] border border-slate-200 bg-slate-100 md:rounded-[3rem]"
    >
      <div
        aria-hidden="true"
        className="pointer-events-none select-none space-y-6 p-4 text-slate-500 opacity-60 blur-[3px] grayscale md:p-10"
      >
        <p className="text-2xl font-black uppercase italic tracking-tighter md:text-3xl">Your classes</p>

        <div className="grid max-w-sm grid-cols-3 gap-2">
          {DURATIONS.map((minutes) => (
            <span key={minutes} className={cn(BOX, "h-11 rounded-xl")}>
              {minutes} min
            </span>
          ))}
        </div>

        <div className="grid gap-8 lg:grid-cols-[minmax(0,24rem)_minmax(0,1fr)]">
          <div className="max-w-sm space-y-3">
            <p className="text-center text-sm font-bold">Month</p>
            <div className="grid grid-cols-7 gap-1 text-center">
              {WEEKDAYS.map((weekday) => (
                <span key={weekday} className="text-xs font-bold">{weekday}</span>
              ))}
              {DAYS.map((day) => (
                <span key={day} className={cn(BOX, "h-10 rounded-lg")}>{day}</span>
              ))}
            </div>
          </div>

          <div className="space-y-3">
            <p className="text-lg font-black">Times</p>
            <div className="grid grid-cols-[repeat(auto-fill,minmax(5.5rem,1fr))] gap-2">
              {TIMES.map((time) => (
                <span key={time} className={cn(BOX, "h-11 rounded-xl")}>{time}</span>
              ))}
            </div>
          </div>
        </div>
      </div>

      <div className="absolute inset-0 flex items-center justify-center p-4">
        <div className="flex max-w-md flex-col items-center gap-5 rounded-[2rem] border border-slate-200 bg-white p-6 text-center shadow-xl md:p-10">
          <span className="flex h-14 w-14 items-center justify-center rounded-full bg-slate-900 text-white">
            <Lock className="h-6 w-6" aria-hidden="true" />
          </span>
          <h2
            id="locked-booking-title"
            className="text-xl font-black uppercase italic leading-tight tracking-tighter text-slate-900 md:text-2xl"
          >
            Class booking is for enrolled students
          </h2>
          <Button
            onClick={onAction}
            className="h-12 rounded-xl bg-slate-900 px-8 font-black uppercase tracking-widest text-white"
          >
            {actionLabel}
          </Button>
        </div>
      </div>
    </section>
  );
}
