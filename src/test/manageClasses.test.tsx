import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { CancellationsTab } from "@/components/classes/admin/CancellationsTab";
import { ConfirmedClassForm } from "@/components/classes/admin/ConfirmedClassForm";
import { RequestsTab } from "@/components/classes/admin/RequestsTab";
import { WeeklyHoursTab } from "@/components/classes/admin/WeeklyHoursTab";
import type { ClassRow } from "@/components/classes/useClasses";
import ManageClasses from "@/pages/ManageClasses";
import { fakeQuery, makeClass, renderWithQueries } from "./classTestUtils";

const mocks = vi.hoisted(() => ({ from: vi.fn(), toast: vi.fn() }));

vi.mock("@/integrations/supabase/client", () => ({ supabase: { from: mocks.from } }));
vi.mock("@/hooks/use-toast", () => ({ toast: mocks.toast }));

type FakeQuery = ReturnType<typeof fakeQuery>;

const SAVED = { data: [{ id: "class-1" }], error: null };
const NO_ROWS = { data: [], error: null };

let classes: FakeQuery;
let profiles: FakeQuery;
let studentNames: FakeQuery;
let availability: FakeQuery;

/** Makes updates of `classes` answer with `result`, and returns that query. */
const answerUpdatesWith = (result: Parameters<typeof fakeQuery>[0]) => {
  const update = fakeQuery(result);
  classes.update.mockReturnValue(update);
  return update;
};

const click = (name: string) => fireEvent.click(screen.getByRole("button", { name }));

beforeEach(() => {
  vi.resetAllMocks();
  classes = fakeQuery({ data: [makeClass(48, { status: "pending" })], error: null });
  profiles = fakeQuery({
    data: [{ user_id: "user-1", first_name: "Test", last_name: "Student", email: "student@example.com" }],
    error: null,
  });
  studentNames = fakeQuery(NO_ROWS);
  availability = fakeQuery(NO_ROWS);
  mocks.from.mockImplementation(
    (table: string) =>
      ({ classes, profiles, student_names: studentNames, class_availability: availability })[table],
  );
});

describe("the names of students", () => {
  it("are the ones chosen in the Student Menu", async () => {
    studentNames = fakeQuery({ data: [{ student_id: "user-1", display_name: "Testy" }], error: null });
    renderWithQueries(<RequestsTab />);

    expect(await screen.findByText("Testy")).toBeTruthy();
    expect(screen.queryByText("Test Student")).toBeNull();
  });

  it("are the account names when the chosen ones can't be loaded", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    studentNames = fakeQuery({ data: null, error: { message: "Denied" } });
    renderWithQueries(<RequestsTab />);

    expect(await screen.findByText("Test Student")).toBeTruthy();
  });
});

describe("answering a request", () => {
  const renderRequest = async () => {
    renderWithQueries(<RequestsTab />);
    await screen.findByText("Test Student");
  };

  it("accepts a request that is still pending, with the link and message", async () => {
    const update = answerUpdatesWith(SAVED);
    await renderRequest();
    fireEvent.change(screen.getByLabelText(/^Meeting link/), { target: { value: " https://meet.example.com/a " } });
    fireEvent.change(screen.getByLabelText(/^Message to the student/), { target: { value: "See you then" } });

    click("Accept");

    await waitFor(() => expect(mocks.toast).toHaveBeenCalledWith({ title: "Class confirmed" }));
    expect(classes.update).toHaveBeenCalledWith({
      status: "confirmed",
      meeting_link: "https://meet.example.com/a",
      reply: "See you then",
    });
    expect(update.eq.mock.calls).toEqual([
      ["id", "class-1"],
      ["status", "pending"],
    ]);
  });

  it("does not accept a link without http(s)", async () => {
    await renderRequest();
    fireEvent.change(screen.getByLabelText(/^Meeting link/), { target: { value: "meet.example.com/a" } });

    click("Accept");

    expect(screen.getByRole("alert").textContent).toMatch(/starts with http/);
    expect(classes.update).not.toHaveBeenCalled();
  });

  it.each(["Accept", "Decline"])("reports an error when %s changes no rows", async (answer) => {
    answerUpdatesWith(NO_ROWS);
    await renderRequest();

    click(answer);

    await waitFor(() =>
      expect(mocks.toast).toHaveBeenCalledWith(
        expect.objectContaining({
          variant: "destructive",
          description: expect.stringMatching(/nothing was saved/i),
        }),
      ),
    );
    expect(mocks.toast).toHaveBeenCalledTimes(1); // so no success message either
  });
});

it("records that the admin cancelled a class, which is what the student's notice depends on", async () => {
  answerUpdatesWith(SAVED);
  const onDone = vi.fn();
  renderWithQueries(
    <ConfirmedClassForm classRow={{ ...makeClass(48), studentName: "Test Student" }} onDone={onDone} />,
  );

  click("Cancel this class");
  click("Yes, cancel");

  await waitFor(() => expect(onDone).toHaveBeenCalledTimes(1));
  expect(classes.update).toHaveBeenCalledWith({ status: "cancelled", cancelled_by: "admin", reply: null });
});

describe("cancellations", () => {
  it("has its own tab", () => {
    renderWithQueries(<ManageClasses />);

    expect(screen.getByRole("tab", { name: "Cancellations" })).toBeTruthy();
  });

  it("lists who cancelled each class and whether it is charged", async () => {
    const cancelled = (id: string, overrides: Partial<ClassRow>) =>
      makeClass(48, { id, topic: id, status: "cancelled", ...overrides });
    classes = fakeQuery({
      data: [
        cancelled("Late", { cancelled_by: "student", late_cancellation: true }),
        cancelled("Ill", {
          cancelled_by: "student",
          late_cancellation: true,
          charge_waived: true,
          waive_reason: "Was ill",
        }),
        cancelled("On time", { cancelled_by: "student" }),
        cancelled("By owner", { cancelled_by: "admin" }),
      ],
      error: null,
    });
    renderWithQueries(<CancellationsTab />);

    const items = await screen.findAllByRole("listitem");

    const expected = [
      ["Late", "Cancelled by: Student", "Charged (late cancellation)", "Mark a justified reason"],
      ["Ill", "Cancelled by: Student", "No charge (justified reason)", "Reason: Was ill", "Undo and charge this class"],
      ["On time", "Cancelled by: Student", "No charge"],
      ["By owner", "Cancelled by: Admin", "No charge"],
    ];
    expect(items).toHaveLength(expected.length);
    expected.forEach((texts, index) => {
      for (const text of ["Test Student", ...texts]) expect(within(items[index]).getByText(text)).toBeTruthy();
    });
    // Only late cancellations have a charge to change.
    expect(items.map((item) => within(item).queryAllByRole("button").length)).toEqual([1, 1, 0, 0]);
  });

  it("asks for classes from 90 days ago onwards, the latest first", async () => {
    classes = fakeQuery(NO_ROWS);
    renderWithQueries(<CancellationsTab />);
    await screen.findByText(/^No cancelled classes/);

    expect(classes.eq).toHaveBeenCalledWith("status", "cancelled");
    expect(classes.order).toHaveBeenCalledWith("starts_at", { ascending: false });
    const [column, from] = classes.gte.mock.calls[0];
    expect(column).toBe("starts_at");
    expect(Math.round((Date.now() - new Date(from).getTime()) / (24 * 60 * 60_000))).toBe(90);
  });

  it("says so when they cannot be loaded", async () => {
    classes = fakeQuery({ data: null, error: { message: "Network down" } });
    renderWithQueries(<CancellationsTab />);

    expect(await screen.findByText("The cancellations could not be loaded.")).toBeTruthy();
  });
});

describe("weekly hours", () => {
  const fillIn = async (weekday: string, start: string, end: string) => {
    renderWithQueries(<WeeklyHoursTab />);
    await screen.findAllByText("Closed");
    fireEvent.change(screen.getByLabelText("Day"), { target: { value: weekday } });
    fireEvent.change(screen.getByLabelText("From (Delft time)"), { target: { value: start } });
    fireEvent.change(screen.getByLabelText("Until (Delft time)"), { target: { value: end } });
  };

  it("sends 0 for Sunday and 24:00 for midnight", async () => {
    await fillIn("0", "18:00", "00:00");

    click("Add hours");

    await waitFor(() => expect(mocks.toast).toHaveBeenCalledWith({ title: "Weekly hours added" }));
    expect(availability.insert).toHaveBeenCalledWith({ weekday: 0, start_time: "18:00", end_time: "24:00" });
  });

  it("does not accept an end before the start", async () => {
    await fillIn("1", "18:00", "17:00");

    expect(screen.getByText("The end time must be later than the start time.")).toBeTruthy();
    expect(screen.getByRole<HTMLButtonElement>("button", { name: "Add hours" }).disabled).toBe(true);
  });
});
