import { expect, it } from "vitest";
import { format } from "date-fns";
import { nextExamDate } from "@/lib/examDate";

// Months count from 0, so 2 is March. All dates are in the local time zone, as in the app.
it.each([
  ["earlier in the year", new Date(2027, 0, 5), "2027-03-10"],
  ["when 1 March is a Wednesday", new Date(2028, 0, 5), "2028-03-08"],
  ["just before the exam day", new Date(2027, 2, 9, 23, 59), "2027-03-10"],
  ["at the start of the exam day", new Date(2027, 2, 10, 0, 0), "2027-03-10"],
  ["at the end of the exam day", new Date(2027, 2, 10, 23, 59), "2027-03-10"],
  ["the day after the exam", new Date(2027, 2, 11, 0, 0), "2028-03-08"],
  ["late in the previous year", new Date(2026, 11, 29), "2027-03-10"],
])("finds the exam date %s", (_when, today, expected) => {
  expect(format(nextExamDate(today), "yyyy-MM-dd")).toBe(expected);
});
