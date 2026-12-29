import { differenceInCalendarDays } from "date-fns";

const MARCH = 2;
const WEDNESDAY = 3;

const secondWednesdayOfMarch = (year: number) => {
  const firstWeekday = new Date(year, MARCH, 1).getDay();
  const firstWednesday = 1 + ((WEDNESDAY - firstWeekday + 7) % 7);
  return new Date(year, MARCH, firstWednesday + 7);
};

/**
 * The entrance exam is on the second Wednesday of March. Returns this year's date up to and
 * including the exam day, and next year's after that. Uses the visitor's own calendar days.
 */
export function nextExamDate(today: Date): Date {
  const thisYear = secondWednesdayOfMarch(today.getFullYear());
  return differenceInCalendarDays(thisYear, today) >= 0
    ? thisYear
    : secondWednesdayOfMarch(today.getFullYear() + 1);
}
