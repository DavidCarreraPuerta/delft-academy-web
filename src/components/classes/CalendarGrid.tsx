import { useEffect, useMemo, useRef } from "react";
import FullCalendar from "@fullcalendar/react";
import timeGridPlugin from "@fullcalendar/timegrid";
import type { DatesSetArg, EventClickArg, EventInput } from "@fullcalendar/core";
import { useIsMobile } from "@/hooks/use-mobile";
import { visibleHours, type TimeSpan } from "./classTimes";
import type { ClassStatus } from "./useClasses";
import "./calendar.css";

const PLUGINS = [timeGridPlugin];
const TIME_FORMAT = { hour: "2-digit", minute: "2-digit", hourCycle: "h23" } as const;

export interface CalendarItem extends TimeSpan {
  id: string;
  title: string;
  status: ClassStatus;
}

export interface CalendarGridProps {
  /** Classes in the visible range. */
  items: CalendarItem[];
  /** Called with whole days, whenever the visible days change. */
  onRangeChange: (range: TimeSpan) => void;
  onItemClick: (id: string) => void;
}

/** Imports FullCalendar: only load it through LazyCalendarGrid. */
export default function CalendarGrid({ items, onRangeChange, onItemClick }: CalendarGridProps) {
  const calendarRef = useRef<FullCalendar>(null);
  const view = useIsMobile() ? "timeGridDay" : "timeGridWeek";

  useEffect(() => {
    const api = calendarRef.current?.getApi();
    if (api && api.view.type !== view) api.changeView(view);
  }, [view]);

  const hours = useMemo(() => visibleHours(items), [items]);

  const events = useMemo<EventInput[]>(
    () =>
      items.map(({ id, title, start, end, status }) => ({
        id,
        title,
        start,
        end,
        classNames: [`class-event-${status}`],
      })),
    [items],
  );

  return (
    <div className="class-calendar">
      <FullCalendar
        ref={calendarRef}
        plugins={PLUGINS}
        initialView={view}
        locale="en-gb"
        firstDay={1}
        timeZone="local"
        height="auto"
        headerToolbar={{ left: "title", center: "", right: "prev,today,next" }}
        buttonText={{ today: "Today" }}
        dayHeaderFormat={{ weekday: "short", day: "numeric" }}
        slotLabelFormat={TIME_FORMAT}
        eventTimeFormat={TIME_FORMAT}
        allDaySlot={false}
        nowIndicator
        slotDuration="00:30:00"
        slotMinTime={hours.min}
        slotMaxTime={hours.max}
        events={events}
        eventInteractive
        eventClick={({ event }: EventClickArg) => onItemClick(event.id)}
        datesSet={({ view: shown }: DatesSetArg) =>
          onRangeChange({ start: shown.currentStart, end: shown.currentEnd })
        }
      />
    </div>
  );
}
