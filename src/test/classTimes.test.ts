import { describe, expect, it } from "vitest";
import {
  bookablePeriod,
  formatSpan,
  groupByDay,
  startLabel,
  startTimes,
  toBookableWindow,
  visibleHours,
} from "@/components/classes/classTimes";

// Built from local parts, so the results are the same in every time zone.
const at = (hour: number, minute = 0) => new Date(2027, 0, 11, hour, minute); // a Monday
const span = (start: Date, end: Date) => ({ start, end });

const ACROSS_MIDNIGHT = [span(at(23), at(25))];

describe("toBookableWindow", () => {
  it("moves the start up and the end down to a quarter of an hour", () => {
    expect(toBookableWindow("2027-01-11T10:07:30Z", "2027-01-11T12:20:00Z")).toEqual({
      start: new Date("2027-01-11T10:15:00Z"),
      end: new Date("2027-01-11T12:15:00Z"),
    });
  });

  it("keeps a window of exactly 60 minutes", () => {
    expect(toBookableWindow("2027-01-11T10:00:00Z", "2027-01-11T11:00:00Z")).not.toBeNull();
  });

  it("drops a window with less than 60 minutes left after rounding", () => {
    expect(toBookableWindow("2027-01-11T10:05:00Z", "2027-01-11T11:10:00Z")).toBeNull();
  });
});

// Fixed zones and instants, so the machine's own time zone plays no part.
describe("start times", () => {
  const UTC = () => 0;
  const NEPAL = () => -345; // UTC+5:45
  /** Amsterdam in 2027: summer time from 28 March to 31 October, both at 01:00 UTC. */
  const AMSTERDAM = (date: Date) =>
    date >= new Date("2027-03-28T01:00Z") && date < new Date("2027-10-31T01:00Z") ? -120 : -60;

  const open = (start: string, end: string) => [span(new Date(start), new Date(end))];
  const iso = (starts: Date[]) => starts.map((start) => start.toISOString().slice(0, 16));

  it.each([
    [60, ["10:00", "10:30", "11:00"]],
    [90, ["10:00", "10:30"]],
    [120, ["10:00"]],
  ] as const)("offers :00 and :30 only where all %i minutes fit", (minutes, expected) => {
    const starts = startTimes(open("2027-01-11T10:00Z", "2027-01-11T12:00Z"), minutes, UTC);

    expect(iso(starts)).toEqual(expected.map((time) => `2027-01-11T${time}`));
  });

  it("offers nothing in a window that is too short for the length", () => {
    expect(startTimes(open("2027-01-11T10:00Z", "2027-01-11T11:15Z"), 90, UTC)).toEqual([]);
  });

  it("does not run from one window into the next", () => {
    const windows = [
      ...open("2027-01-11T10:00Z", "2027-01-11T11:00Z"),
      ...open("2027-01-11T11:30Z", "2027-01-11T12:30Z"),
    ];

    expect(iso(startTimes(windows, 60, UTC))).toEqual(["2027-01-11T10:00", "2027-01-11T11:30"]);
  });

  it("skips the quarter hours of a trimmed window when a half hour fits", () => {
    const starts = startTimes(open("2027-01-11T10:15Z", "2027-01-11T11:45Z"), 60, UTC);

    expect(iso(starts)).toEqual(["2027-01-11T10:30"]);
  });

  it("offers only the earliest quarter hour when no half hour fits", () => {
    const starts = startTimes(open("2027-01-11T10:15Z", "2027-01-11T11:15Z"), 60, UTC);

    expect(iso(starts)).toEqual(["2027-01-11T10:15"]);
  });

  it("uses the half hours of the local clock, not those of UTC", () => {
    const starts = startTimes(open("2027-01-11T10:00Z", "2027-01-11T12:00Z"), 60, NEPAL);

    expect(starts.map((start) => startLabel(start, starts, NEPAL))).toEqual(["16:00", "16:30"]);
  });

  it("puts the times of a window across midnight on the local day each one starts", () => {
    const starts = startTimes(open("2027-01-11T22:00Z", "2027-01-12T00:30Z"), 60, AMSTERDAM);
    const days = groupByDay(starts, AMSTERDAM);

    expect([...days.keys()]).toEqual(["2027-01-11", "2027-01-12"]);
    expect(iso(days.get("2027-01-11"))).toEqual(["2027-01-11T22:00", "2027-01-11T22:30"]);
    expect(iso(days.get("2027-01-12"))).toEqual(["2027-01-11T23:00", "2027-01-11T23:30"]);
  });

  it("skips the hour that does not exist when summer time starts", () => {
    const starts = startTimes(open("2027-03-28T00:00Z", "2027-03-28T02:30Z"), 60, AMSTERDAM);

    expect(starts.map((start) => startLabel(start, starts, AMSTERDAM))).toEqual([
      "01:00",
      "01:30",
      "03:00",
      "03:30",
    ]);
  });

  it("tells the two equal times apart when summer time ends", () => {
    const starts = startTimes(open("2027-10-31T00:00Z", "2027-10-31T02:30Z"), 60, AMSTERDAM);

    expect(starts.map((start) => startLabel(start, starts, AMSTERDAM))).toEqual([
      "02:00 (before the clock change)",
      "02:30 (before the clock change)",
      "02:00 (after the clock change)",
      "02:30 (after the clock change)",
    ]);
    expect([...groupByDay(starts, AMSTERDAM).keys()]).toEqual(["2027-10-31"]);
  });
});

it("lets classes be booked from 24 hours to 8 weeks ahead", () => {
  expect(bookablePeriod(new Date("2027-01-11T10:00Z"))).toEqual(
    span(new Date("2027-01-12T10:00Z"), new Date("2027-03-08T10:00Z")),
  );
});

describe("visibleHours", () => {
  it("falls back to 08:00 - 22:00 when there is nothing to show", () => {
    expect(visibleHours([])).toEqual({ min: "08:00:00", max: "22:00:00" });
  });

  it("covers all times with an hour to spare", () => {
    expect(visibleHours([span(at(16), at(20)), span(at(10, 30), at(11, 30))])).toEqual({
      min: "09:00:00",
      max: "21:00:00",
    });
  });

  it("does not go past midnight when a window ends there", () => {
    expect(visibleHours([span(at(20), at(24))])).toEqual({ min: "19:00:00", max: "24:00:00" });
  });

  it("shows the whole day when a window crosses midnight", () => {
    expect(visibleHours(ACROSS_MIDNIGHT)).toEqual({ min: "00:00:00", max: "24:00:00" });
  });
});

describe("formatSpan", () => {
  it("names the second day only when the class really runs into it", () => {
    expect(formatSpan(span(at(23), at(24)))).toBe("Monday 11 January, 23:00 - 00:00");
    expect(formatSpan(span(at(23), at(25)))).toBe("Monday 11 January, 23:00 - Tuesday 12 January, 01:00");
  });
});
