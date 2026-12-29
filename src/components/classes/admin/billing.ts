import { format } from "date-fns";
import type { StudentNames } from "./useManageClasses";

/** A row of the billable_classes view. The database never returns nulls for the other columns. */
export interface BillableRow {
  id: string;
  student_id: string;
  topic: string;
  starts_at: string;
  ends_at: string;
  duration_minutes: number;
  kind: "completed" | "late_cancellation";
  charge_waived: boolean;
  waive_reason: string | null;
  /** First day of the month in Delft time, for example "2027-01-01". */
  billing_month: string;
}

export type BillableClass = BillableRow & StudentNames;

export interface StudentBill extends StudentNames {
  studentId: string;
  /** Everything of the month, including items that are not charged. */
  items: BillableClass[];
  /** The totals leave out items that are not charged. */
  chargedCount: number;
  chargedMinutes: number;
}

/** One bill per student, sorted by name. The items keep their order. */
export function groupByStudent(rows: BillableClass[]): StudentBill[] {
  const bills = new Map<string, StudentBill>();
  for (const row of rows) {
    let bill = bills.get(row.student_id);
    if (!bill) {
      bill = {
        studentId: row.student_id,
        studentName: row.studentName,
        accountName: row.accountName,
        studentEmail: row.studentEmail,
        items: [],
        chargedCount: 0,
        chargedMinutes: 0,
      };
      bills.set(row.student_id, bill);
    }
    bill.items.push(row);
    if (!row.charge_waived) {
      bill.chargedCount += 1;
      bill.chargedMinutes += row.duration_minutes;
    }
  }
  return [...bills.values()].sort(
    (a, b) => a.studentName.localeCompare(b.studentName) || a.studentId.localeCompare(b.studentId),
  );
}

export function formatHours(minutes: number) {
  const hours = Number((minutes / 60).toFixed(2));
  return `${hours} ${hours === 1 ? "hour" : "hours"}`;
}

// Bills follow Delft time, so that a class is shown in the month it is billed in.
const DELFT = "Europe/Amsterdam";
const DELFT_DAY = new Intl.DateTimeFormat("en-GB", {
  timeZone: DELFT,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});
const DELFT_DATE = new Intl.DateTimeFormat("en-GB", {
  timeZone: DELFT,
  day: "numeric",
  month: "long",
  year: "numeric",
});
const DELFT_TIME = new Intl.DateTimeFormat("en-GB", {
  timeZone: DELFT,
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

/** The day of a moment in Delft, for example "2027-01-11". */
export function delftDayOf(date: Date) {
  const parts = DELFT_DAY.formatToParts(date);
  const valueOf = (type: "year" | "month" | "day") => parts.find((part) => part.type === type)?.value;
  return `${valueOf("year")}-${valueOf("month")}-${valueOf("day")}`;
}

/** The billing month of a moment, written like the billing_month column. */
export const billingMonthOf = (date: Date) => `${delftDayOf(date).slice(0, 7)}-01`;

const toLocalDate = (month: string, shift = 0) => {
  const [year, monthNumber] = month.split("-").map(Number);
  return new Date(year, monthNumber - 1 + shift, 1);
};

export const shiftMonth = (month: string, shift: number) => format(toLocalDate(month, shift), "yyyy-MM-dd");
export const formatMonth = (month: string) => format(toLocalDate(month), "MMMM yyyy");

export const formatDelftTime = (moment: string) => {
  const date = new Date(moment);
  return `${DELFT_DATE.format(date)}, ${DELFT_TIME.format(date)}`;
};
