import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import {
  billingMonthOf,
  formatDelftTime,
  formatHours,
  formatMonth,
  groupByStudent,
  shiftMonth,
  type BillableClass,
} from "@/components/classes/admin/billing";
import { ChargeControl } from "@/components/classes/admin/ChargeControl";
import Billing from "@/pages/Billing";
import { fakeQuery, renderWithQueries } from "./classTestUtils";

const mocks = vi.hoisted(() => ({ from: vi.fn(), toast: vi.fn() }));

vi.mock("@/integrations/supabase/client", () => ({ supabase: { from: mocks.from } }));
vi.mock("@/hooks/use-toast", () => ({ toast: mocks.toast }));

const makeItem = (overrides: Partial<BillableClass> = {}): BillableClass => ({
  id: "class-1",
  student_id: "user-1",
  topic: "Calculus",
  starts_at: "2027-01-11T15:30:00Z",
  ends_at: "2027-01-11T16:30:00Z",
  duration_minutes: 60,
  kind: "completed",
  charge_waived: false,
  waive_reason: null,
  billing_month: "2027-01-01",
  studentName: "Test Student",
  accountName: "Test Student",
  studentEmail: "student@example.com",
  ...overrides,
});

let billable: ReturnType<typeof fakeQuery>;
let classes: ReturnType<typeof fakeQuery>;
let profiles: ReturnType<typeof fakeQuery>;
let invoices: ReturnType<typeof fakeQuery>;

const answerWith = (rows: BillableClass[]) => fakeQuery({ data: rows, error: null, count: rows.length });
const click = (name: string) => fireEvent.click(screen.getByRole("button", { name }));

beforeEach(() => {
  vi.resetAllMocks();
  billable = answerWith([]);
  classes = fakeQuery({ data: [{ id: "class-1" }], error: null });
  profiles = fakeQuery({
    data: [
      { user_id: "user-1", first_name: "Test", last_name: "Student", email: "student@example.com" },
      { user_id: "user-2", first_name: "Another", last_name: "Student", email: "another@example.com" },
    ],
    error: null,
  });
  invoices = fakeQuery({ data: [], error: null, count: 0 });
  mocks.from.mockImplementation(
    (table: string) =>
      ({
        billable_classes: billable,
        classes,
        profiles,
        student_names: fakeQuery({ data: [], error: null }),
        invoices,
        invoice_settings: fakeQuery({ data: null, error: null }),
      })[table],
  );
});

afterEach(() => void vi.useRealTimers());

describe("grouping and totals", () => {
  it("groups by student, sorted by name, and leaves waived items out of the totals", () => {
    const bills = groupByStudent([
      makeItem({ id: "a", student_id: "z", studentName: "Zoe", duration_minutes: 90 }),
      makeItem({ id: "b", student_id: "a", studentName: "Adam", charge_waived: true }),
      makeItem({ id: "c", student_id: "z", studentName: "Zoe", kind: "late_cancellation" }),
      makeItem({ id: "d", student_id: "z", studentName: "Zoe", duration_minutes: 120, charge_waived: true }),
    ]);

    expect(
      bills.map((bill) => [bill.studentName, bill.items.map((item) => item.id), bill.chargedCount, bill.chargedMinutes]),
    ).toEqual([
      ["Adam", ["b"], 0, 0],
      ["Zoe", ["a", "c", "d"], 2, 150],
    ]);
  });

  it("keeps two students with the same name apart", () => {
    const bills = groupByStudent([makeItem({ student_id: "2" }), makeItem({ student_id: "1" })]);

    expect(bills.map((bill) => bill.studentId)).toEqual(["1", "2"]);
  });

  it("gives nothing for a month without classes", () => {
    expect(groupByStudent([])).toEqual([]);
  });

  it.each([
    [0, "0 hours"],
    [60, "1 hour"],
    [150, "2.5 hours"],
  ])("writes %i minutes as %s", (minutes, expected) => {
    expect(formatHours(minutes)).toBe(expected);
  });
});

describe("months", () => {
  it.each([
    ["2027-01-31T22:59:59Z", "2027-01-01"], // winter: Delft is one hour ahead of UTC
    ["2027-01-31T23:00:00Z", "2027-02-01"],
    ["2027-06-30T21:59:59Z", "2027-06-01"], // summer: two hours
    ["2027-06-30T22:00:00Z", "2027-07-01"],
    ["2026-12-31T23:00:00Z", "2027-01-01"],
  ])("%s belongs to %s in Delft", (moment, month) => {
    expect(billingMonthOf(new Date(moment))).toBe(month);
  });

  it("moves across years", () => {
    expect(shiftMonth("2027-01-01", -1)).toBe("2026-12-01");
    expect(shiftMonth("2026-12-01", 1)).toBe("2027-01-01");
    expect(formatMonth("2026-12-01")).toBe("December 2026");
  });

  it("shows times in Delft time", () => {
    expect(formatDelftTime("2027-01-31T23:00:00Z")).toBe("1 February 2027, 00:00");
  });
});

describe("the billing page", () => {
  const renderIn = (now: string) => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date(now));
    renderWithQueries(<Billing />);
  };

  it("shows the current month in Delft", async () => {
    renderIn("2027-01-31T23:30:00Z");

    expect(await screen.findByText("No completed classes or late cancellations in February 2027.")).toBeTruthy();
    expect(billable.eq).toHaveBeenCalledWith("billing_month", "2027-02-01");
    expect(screen.getByText("No invoices for February 2027 yet.")).toBeTruthy();
  });

  it("goes back a month and returns to the current one", async () => {
    renderIn("2027-01-15T12:00:00Z");
    const next = screen.getByRole<HTMLButtonElement>("button", { name: "Next month" });
    expect(next.disabled).toBe(true);

    click("Previous month");

    expect(await screen.findByText("No completed classes or late cancellations in December 2026.")).toBeTruthy();
    expect(billable.eq).toHaveBeenLastCalledWith("billing_month", "2026-12-01");
    expect(next.disabled).toBe(false);

    click("Current month");
    expect(await screen.findByText("No completed classes or late cancellations in January 2027.")).toBeTruthy();
  });

  it("lists each student's items and totals, with waived items marked", async () => {
    billable = answerWith([
      makeItem({ id: "a", duration_minutes: 90 }),
      makeItem({ id: "b", topic: "Physics", kind: "late_cancellation" }),
      makeItem({ id: "c", topic: "Algebra", charge_waived: true, waive_reason: "Did not take place" }),
      makeItem({ id: "d", student_id: "user-2" }),
    ]);
    renderIn("2027-01-31T12:00:00Z");

    const bill = within(await screen.findByRole("region", { name: "Test Student" }));
    expect(bill.getByText("2 charged classes, 2.5 hours")).toBeTruthy();
    const [completed, late, waived] = bill.getAllByRole("listitem").map((item) => within(item));
    expect(completed.getByText("11 January 2027, 16:30, 90 minutes")).toBeTruthy();
    expect(completed.getByText("Completed")).toBeTruthy();
    expect(late.getByText("Late cancellation")).toBeTruthy();
    expect(late.queryByText(/^No charge/)).toBeNull();
    expect(waived.getByText("No charge (justified reason), not in the total")).toBeTruthy();
    expect(waived.getByText("Reason: Did not take place")).toBeTruthy();

    const other = within(screen.getByRole("region", { name: "Another Student" }));
    expect(other.getByText("1 charged class, 1 hour")).toBeTruthy();
  });

  it("keeps loading until the whole month is there", async () => {
    const page = (id: string) => fakeQuery({ data: [makeItem({ id, topic: id })], error: null, count: 2 });
    billable.range.mockReturnValueOnce(page("First")).mockReturnValueOnce(page("Second"));
    renderIn("2027-01-31T12:00:00Z");

    expect(await screen.findByText("2 charged classes, 2 hours")).toBeTruthy();
    expect(billable.range.mock.calls).toEqual([
      [0, 999],
      [1, 1000],
    ]);
  });

  it.each([
    ["the classes", () => (billable = fakeQuery({ data: null, error: { message: "Network down" } }))],
    ["part of the month", () => (billable = fakeQuery({ data: [], error: null, count: 2 }))],
    [
      "the names",
      () => {
        billable = answerWith([makeItem()]);
        profiles = fakeQuery({ data: null, error: { message: "Network down" } });
      },
    ],
  ])("shows an error instead of an incomplete bill when %s can't be loaded", async (_what, prepare) => {
    prepare();
    renderIn("2027-01-31T12:00:00Z");

    expect(await screen.findByText("The classes of this month could not be loaded.")).toBeTruthy();
    expect(screen.queryByText(/charged class/)).toBeNull();
  });
});

describe("marking a justified reason", () => {
  const renderControl = (overrides: Partial<BillableClass> = {}) =>
    renderWithQueries(<ChargeControl classRow={makeItem(overrides)} />);
  const openForm = () => {
    click("Mark a justified reason: Calculus");
    return screen.getByLabelText<HTMLTextAreaElement>("Justified reason");
  };

  it("needs a reason, limits it like the database does, and warns that the student may see it", () => {
    renderControl();
    const input = openForm();
    expect(input.maxLength).toBe(500);
    expect(screen.getByText(/The student may be able to see this/)).toBeTruthy();

    fireEvent.change(input, { target: { value: "   " } });
    click("Do not charge this class");

    expect(screen.getByRole("alert").textContent).toBe("Please add a reason.");
    expect(document.activeElement).toBe(input);
    expect(classes.update).not.toHaveBeenCalled();
  });

  it("saves the reason for a class that is still charged", async () => {
    renderControl();
    fireEvent.change(openForm(), { target: { value: " Illness " } });

    click("Do not charge this class");

    await waitFor(() => expect(mocks.toast).toHaveBeenCalledWith({ title: "This class will not be charged" }));
    expect(classes.update).toHaveBeenCalledWith({ charge_waived: true, waive_reason: "Illness" });
    expect(classes.eq.mock.calls).toEqual([
      ["id", "class-1"],
      ["charge_waived", false],
    ]);
  });

  it("undoes it and removes the reason", async () => {
    renderControl({ charge_waived: true, waive_reason: "Illness" });
    expect(screen.getByText("Reason: Illness")).toBeTruthy();

    click("Undo and charge this class: Calculus");

    await waitFor(() => expect(mocks.toast).toHaveBeenCalledWith({ title: "This class will be charged" }));
    expect(classes.update).toHaveBeenCalledWith({ charge_waived: false, waive_reason: null });
    expect(classes.eq.mock.calls).toEqual([
      ["id", "class-1"],
      ["charge_waived", true],
    ]);
  });

  const expectOnlyError = async (description: unknown) => {
    await waitFor(() =>
      expect(mocks.toast).toHaveBeenCalledWith(expect.objectContaining({ variant: "destructive", description })),
    );
    expect(mocks.toast).toHaveBeenCalledTimes(1); // so no success message either
  };

  it.each([
    ["no rows change", { data: [], error: null }, expect.stringMatching(/nothing was saved/i)],
    ["the database refuses", { data: null, error: { message: "Denied" } }, "Denied"],
  ])("reports an error and keeps the text when %s", async (_case, result, description) => {
    classes = fakeQuery(result);
    renderControl();
    const input = openForm();
    fireEvent.change(input, { target: { value: "Illness" } });

    click("Do not charge this class");

    await expectOnlyError(description);
    expect(input.value).toBe("Illness");
  });

  it("reports an error when undoing changes no rows", async () => {
    classes = fakeQuery({ data: [], error: null });
    renderControl({ charge_waived: true, waive_reason: "Illness" });

    click("Undo and charge this class: Calculus");

    await expectOnlyError(expect.stringMatching(/nothing was saved/i));
  });
});
