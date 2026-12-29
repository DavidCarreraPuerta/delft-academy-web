import { useState, type FormEvent } from "react";
import { Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { QueryError } from "../QueryError";
import { SELECT_CLASS } from "../selectClass";
import { useAddWeeklyHours, useDeleteWeeklyHours, useWeeklyHours } from "./useManageClasses";

/** Monday first; the values match the database, where 0 is Sunday. */
const WEEKDAYS = [
  { value: 1, name: "Monday" },
  { value: 2, name: "Tuesday" },
  { value: 3, name: "Wednesday" },
  { value: 4, name: "Thursday" },
  { value: 5, name: "Friday" },
  { value: 6, name: "Saturday" },
  { value: 0, name: "Sunday" },
];

/** The database returns HH:MM:SS. */
const shortTime = (time: string) => time.slice(0, 5);

export function WeeklyHoursTab() {
  const weeklyHours = useWeeklyHours();
  const addHours = useAddWeeklyHours();
  const deleteHours = useDeleteWeeklyHours();
  const [weekday, setWeekday] = useState(1);
  const [start, setStart] = useState("16:00");
  const [end, setEnd] = useState("20:00");

  // A time field can't hold 24:00, but the database needs it for "until midnight".
  const endTime = end === "00:00" ? "24:00" : end;
  const isComplete = start !== "" && end !== "";
  // HH:MM strings sort in time order.
  const isValid = isComplete && endTime > start;
  const overlapping = isValid
    ? (weeklyHours.data ?? []).filter(
        (row) =>
          row.weekday === weekday && shortTime(row.start_time) < endTime && shortTime(row.end_time) > start,
      )
    : [];

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    if (!isValid) return;
    addHours.mutate({ weekday, start_time: start, end_time: endTime });
  };

  return (
    <div className="space-y-8">
      <form onSubmit={handleSubmit} noValidate className="space-y-4">
        <p className="text-sm font-medium text-slate-600">
          Students can request classes in these hours, every week. All times are in Delft time.
        </p>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4 lg:items-end">
          <div className="space-y-2">
            <Label htmlFor="hours-weekday">Day</Label>
            <select
              id="hours-weekday"
              className={SELECT_CLASS}
              value={weekday}
              onChange={(event) => setWeekday(Number(event.target.value))}
            >
              {WEEKDAYS.map(({ value, name }) => (
                <option key={value} value={value}>
                  {name}
                </option>
              ))}
            </select>
          </div>
          <div className="space-y-2">
            <Label htmlFor="hours-start">From (Delft time)</Label>
            <Input
              id="hours-start"
              type="time"
              step={900}
              value={start}
              onChange={(event) => setStart(event.target.value)}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="hours-end">Until (Delft time)</Label>
            <Input
              id="hours-end"
              type="time"
              step={900}
              value={end}
              onChange={(event) => setEnd(event.target.value)}
              aria-describedby="hours-end-help"
            />
          </div>
          <Button type="submit" variant="navy" disabled={!isValid || addHours.isPending}>
            {addHours.isPending ? "Adding..." : "Add hours"}
          </Button>
        </div>
        <p id="hours-end-help" className="text-sm text-slate-600">
          Use 00:00 as the end time for midnight.
        </p>
        <div role="status" className="text-sm font-medium">
          {isComplete && !isValid && <p className="text-red-700">The end time must be later than the start time.</p>}
          {overlapping.length > 0 && (
            <p className="rounded-2xl bg-orange-50 p-3 text-orange-900">
              This overlaps with hours you already have:{" "}
              {overlapping.map((row) => `${shortTime(row.start_time)} - ${shortTime(row.end_time)}`).join(", ")}. You
              can still add it.
            </p>
          )}
        </div>
      </form>

      {weeklyHours.isPending ? (
        <Skeleton className="h-48 w-full rounded-2xl" role="status" aria-label="Loading weekly hours" />
      ) : !weeklyHours.data ? (
        <QueryError message="The weekly hours could not be loaded." onRetry={() => void weeklyHours.refetch()} />
      ) : (
        <dl className="divide-y divide-slate-200">
          {WEEKDAYS.map(({ value, name }) => {
            const rows = weeklyHours.data.filter((row) => row.weekday === value);
            return (
              <div key={value} className="grid gap-2 py-3 sm:grid-cols-[8rem_1fr] sm:items-center">
                <dt className="text-sm font-bold text-slate-900">{name}</dt>
                <dd className="flex flex-wrap gap-2 text-sm text-slate-700">
                  {rows.length === 0 && "Closed"}
                  {rows.map((row) => {
                    const hours = `${shortTime(row.start_time)} - ${shortTime(row.end_time)}`;
                    return (
                      <span key={row.id} className="inline-flex items-center gap-1 rounded-xl bg-slate-100 pl-3">
                        {hours}
                        <Button
                          size="icon"
                          variant="ghost"
                          aria-label={`Delete ${name} ${hours}`}
                          disabled={deleteHours.isPending}
                          onClick={() => deleteHours.mutate(row.id)}
                        >
                          <Trash2 aria-hidden="true" />
                        </Button>
                      </span>
                    );
                  })}
                </dd>
              </div>
            );
          })}
        </dl>
      )}
    </div>
  );
}
