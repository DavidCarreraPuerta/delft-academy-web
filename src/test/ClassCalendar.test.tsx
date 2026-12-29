import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, fireEvent, screen, waitFor, within } from "@testing-library/react";
import { addDays, addMonths, set, setHours, startOfDay, startOfMonth } from "date-fns";
import { ClassCalendar } from "@/components/classes/ClassCalendar";
import { ClassDetailsDialog } from "@/components/classes/ClassDetailsDialog";
import { formatDay } from "@/components/classes/classTimes";
import { cancellationRule, type ClassRow } from "@/components/classes/useClasses";
import { fakeQuery, makeClass, renderWithQueries } from "./classTestUtils";

const HOUR = 60 * 60_000;

const mocks = vi.hoisted(() => ({
  from: vi.fn(),
  getOpenTimes: vi.fn(),
  requestClass: vi.fn(),
  cancelClass: vi.fn(),
  toast: vi.fn(),
  onClose: vi.fn(),
}));

vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    from: mocks.from,
    rpc: (name: string, args: unknown) => {
      if (name === "get_open_times") return mocks.getOpenTimes(args);
      return name === "request_class" ? mocks.requestClass(args) : mocks.cancelClass(name, args);
    },
  },
}));
vi.mock("@/hooks/use-toast", () => ({ toast: mocks.toast }));

// Local times on a day inside the bookable period.
const DAY_1 = addDays(startOfDay(new Date()), 3);
const at = (hours: number, minutes = 0) => set(DAY_1, { hours, minutes });

const answerWithWindows = (...windows: [Date, Date][]) =>
  mocks.getOpenTimes.mockResolvedValue({
    data: windows.map(([start, end]) => ({ starts_at: start.toISOString(), ends_at: end.toISOString() })),
    error: null,
  });

const timesIn = (group: HTMLElement) =>
  within(group)
    .getAllByRole("button")
    .map((button) => button.textContent);
const timesOf = (day: Date) => timesIn(screen.getByRole("group", { name: formatDay(day) }));
const findTimes = async (day: Date) => timesIn(await screen.findByRole("group", { name: formatDay(day) }));

const renderCalendar = (classes: ClassRow[] = []) => {
  const query = fakeQuery({ data: classes, error: null });
  mocks.from.mockReturnValue(query);
  renderWithQueries(<ClassCalendar userId="user-1" />);
  return query;
};

beforeEach(() => {
  vi.resetAllMocks();
  answerWithWindows([at(16), at(19)]);
  mocks.requestClass.mockResolvedValue({ data: "class-1", error: null });
  mocks.cancelClass.mockResolvedValue({ data: null, error: null });
});

describe("choosing a time", () => {
  it("loads the open times of the whole bookable period in one request", async () => {
    renderCalendar();
    await findTimes(DAY_1);

    expect(mocks.getOpenTimes).toHaveBeenCalledTimes(1);
    const [{ _from, _to }] = mocks.getOpenTimes.mock.calls[0];
    expect(new Date(_from).getTime()).toBeLessThanOrEqual(Date.now() + 24 * HOUR);
    expect(new Date(_to).getTime()).toBeGreaterThanOrEqual(Date.now() + 56 * 24 * HOUR);
  });

  it("starts with 60 minutes and the first available day", async () => {
    renderCalendar();

    expect(await findTimes(DAY_1)).toEqual(["16:00", "16:30", "17:00", "17:30", "18:00"]);
    expect(screen.getByRole<HTMLInputElement>("radio", { name: "60 min" }).checked).toBe(true);
  });

  it("shows the cancellation policy before a time is chosen", async () => {
    renderCalendar();
    await findTimes(DAY_1);

    expect(
      screen.getByText(
        "Free cancellation up to 24 hours before the class. After that, the class is charged in full. If you are ill or have an emergency, contact us.",
      ),
    ).toBeTruthy();
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("offers only the times where the chosen length fits", async () => {
    renderCalendar();
    await findTimes(DAY_1);

    fireEvent.click(screen.getByRole("radio", { name: "120 min" }));

    expect(await findTimes(DAY_1)).toEqual(["16:00", "16:30", "17:00"]);
  });

  it("enables only the days with open times, and shows the times of the chosen day", async () => {
    // Both days in one month, whatever today is.
    const month = addMonths(startOfMonth(new Date()), 1);
    const [first, closed, second] = [9, 10, 11].map((days) => addDays(month, days));
    answerWithWindows([setHours(first, 16), setHours(first, 17)], [setHours(second, 10), setHours(second, 11)]);
    renderCalendar();
    await findTimes(first);
    const dayButton = (day: Date) =>
      screen.getByRole<HTMLButtonElement>("gridcell", { name: formatDay(day) });

    expect(dayButton(first).getAttribute("aria-selected")).toBe("true");
    expect([first, closed, second].map((day) => dayButton(day).disabled)).toEqual([false, true, false]);

    fireEvent.click(dayButton(second));

    expect(await findTimes(second)).toEqual(["10:00"]);
    expect(dayButton(second).getAttribute("aria-selected")).toBe("true");
  });

  it("says so when there are no open times", async () => {
    answerWithWindows();
    renderCalendar();

    expect(await screen.findByText(/no open times at the moment/i)).toBeTruthy();
    expect(screen.queryByRole("grid")).toBeNull();
  });

  it("suggests a shorter class when only the chosen length does not fit", async () => {
    answerWithWindows([at(16), at(17)]);
    renderCalendar();
    await findTimes(DAY_1);

    fireEvent.click(screen.getByRole("radio", { name: "90 min" }));

    expect(await screen.findByText(/no open times for 90 minutes/i)).toBeTruthy();
    expect(screen.getByRole("radio", { name: "60 min" })).toBeTruthy();
  });

  it("reports open times that fail to load and can try again", async () => {
    mocks.getOpenTimes.mockResolvedValue({ data: null, error: { message: "Network down" } });
    renderCalendar();
    expect(await screen.findByText("The open times could not be loaded.")).toBeTruthy();

    answerWithWindows([at(16), at(17)]);
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));

    expect(await findTimes(DAY_1)).toEqual(["16:00"]);
  });
});

describe("requesting the chosen time", () => {
  const openForm = async (time: string) => {
    await findTimes(DAY_1);
    fireEvent.click(screen.getByRole("button", { name: time }));
    return screen.findByRole("dialog");
  };
  const topicInput = () => screen.getByLabelText<HTMLInputElement>("Topic");
  const typeTopic = () => fireEvent.change(topicInput(), { target: { value: "Calculus" } });
  const send = () => fireEvent.click(screen.getByRole("button", { name: "Send request" }));

  it("sends the chosen time and length, then confirms and refreshes the open times", async () => {
    renderCalendar();
    await findTimes(DAY_1);
    fireEvent.click(screen.getByRole("radio", { name: "90 min" }));
    await openForm("16:30");
    typeTopic();
    answerWithWindows([at(18), at(20)]);

    send();

    expect(await screen.findByText(/It is waiting for approval/)).toBeTruthy();
    expect(mocks.requestClass.mock.calls).toEqual([
      [
        {
          _starts_at: at(16, 30).toISOString(),
          _duration_minutes: 90,
          _topic: "Calculus",
          _notes: undefined,
        },
      ],
    ]);
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    await waitFor(() => expect(timesOf(DAY_1)).toEqual(["18:00", "18:30"]));
  });

  it("keeps the form and its text when the time was just taken, and lets another time be chosen", async () => {
    const message = "That time has just been taken. Please pick another one.";
    mocks.requestClass.mockResolvedValue({ data: null, error: { message } });
    renderCalendar();
    await openForm("16:00");
    typeTopic();
    answerWithWindows([at(17), at(20)]);

    send();

    expect(await screen.findByText(message)).toBeTruthy();
    expect(await screen.findByText(/no longer open/i)).toBeTruthy();
    expect(topicInput().value).toBe("Calculus");

    fireEvent.click(screen.getByRole("button", { name: "Choose another time" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(timesOf(DAY_1)).toEqual(["17:00", "17:30", "18:00", "18:30", "19:00"]);

    await openForm("17:00");
    expect(topicInput().value).toBe("Calculus");
    expect(screen.queryByText(message)).toBeNull();
  });

  it("clears a chosen time that has gone when the window gets the focus again", async () => {
    renderCalendar();
    await openForm("16:00");
    fireEvent.click(screen.getByRole("button", { name: "Close" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(screen.getByRole("button", { name: "16:00" }).getAttribute("aria-pressed")).toBe("true");
    answerWithWindows([at(17), at(18)]);

    act(() => void window.dispatchEvent(new Event("visibilitychange")));

    await waitFor(() => expect(timesOf(DAY_1)).toEqual(["17:00"]));
    expect(screen.queryByRole("button", { pressed: true })).toBeNull();
  });
});

describe("upcoming classes", () => {
  const findUpcoming = async () => within(await screen.findByRole("region", { name: "Upcoming classes" }));

  it("lists only pending and confirmed classes, with status and meeting link", async () => {
    renderCalendar([
      makeClass(-5, { id: "past", topic: "Past class" }),
      makeClass(30, { id: "a", topic: "Physics", status: "pending" }),
      makeClass(50, { id: "b", topic: "Algebra", meeting_link: "https://meet.example.com/a" }),
      makeClass(60, { id: "c", topic: "Declined class", status: "declined" }),
      makeClass(70, { id: "d", topic: "Cancelled class", status: "cancelled", cancelled_by: "admin" }),
    ]);

    const items = (await findUpcoming()).getAllByRole("listitem");

    expect(items).toHaveLength(2);
    expect(within(items[0]).getByText("Physics")).toBeTruthy();
    expect(within(items[0]).getByText("Pending: waiting for approval")).toBeTruthy();
    expect(within(items[0]).queryByRole("link")).toBeNull();
    expect(within(items[1]).getByText("Algebra")).toBeTruthy();
    expect(within(items[1]).getByText("Confirmed")).toBeTruthy();
    expect(within(items[1]).getByRole("link").getAttribute("href")).toBe("https://meet.example.com/a");
  });

  it("opens the details of a class and returns the focus afterwards", async () => {
    renderCalendar([makeClass(48, { reply: "Bring your notes" })]);
    const details = await screen.findByRole("button", { name: "Details: Calculus" });

    fireEvent.click(details);

    const dialog = within(screen.getByRole("dialog"));
    expect(dialog.getByRole("heading", { name: "Calculus" })).toBeTruthy();
    expect(dialog.getByText("Bring your notes")).toBeTruthy();
    expect(dialog.getByRole("button", { name: "Cancel this class" })).toBeTruthy();

    fireEvent.click(dialog.getByRole("button", { name: "Close" }));
    await waitFor(() => expect(document.activeElement).toBe(details));
  });

  it("shows the next confirmed class", async () => {
    renderCalendar([makeClass(48)]);

    const banner = within(await screen.findByRole("region", { name: "Next class" }));

    expect(banner.getByText("Calculus")).toBeTruthy();
  });

  it("says so when the classes cannot be loaded", async () => {
    mocks.from.mockReturnValue(fakeQuery({ data: null, error: { message: "Network down" } }));

    renderWithQueries(<ClassCalendar userId="user-1" />);

    expect(await screen.findByText("Your classes could not be loaded.")).toBeTruthy();
  });
});

describe("notice of a class cancelled by the admin", () => {
  const cancelled = (startsInHours: number, overrides: Partial<ClassRow> = {}) =>
    makeClass(startsInHours, { status: "cancelled", cancelled_by: "admin", ...overrides });
  const findNotices = async () => within(await screen.findByRole("region", { name: "Cancelled classes" }));

  it("shows the class and the message, and asks the database for these classes", async () => {
    const query = renderCalendar([cancelled(48, { reply: "I am ill, sorry" })]);

    const notices = await findNotices();

    expect(notices.getByText("Calculus")).toBeTruthy();
    expect(notices.getByText("I am ill, sorry")).toBeTruthy();
    expect(query.or).toHaveBeenCalledWith("status.neq.cancelled,cancelled_by.eq.admin");
  });

  it("is also shown without a message", async () => {
    renderCalendar([cancelled(48)]);

    const notices = await findNotices();

    expect(notices.getByText("Calculus")).toBeTruthy();
    expect(notices.queryByText("Message from your tutor:")).toBeNull();
  });

  it("is not shown for past classes or classes the student cancelled", async () => {
    renderCalendar([
      cancelled(-2, { id: "past", topic: "Past class" }),
      cancelled(48, { id: "own", topic: "Cancelled by student", cancelled_by: "student" }),
      cancelled(48, { id: "upcoming" }),
    ]);

    const notices = await findNotices();

    expect(notices.getAllByRole("listitem")).toHaveLength(1);
    expect(notices.getByText("Calculus")).toBeTruthy();
  });
});

describe("closing notices", () => {
  const STORAGE_KEY = "closed_class_notices:user-1";
  const CLASSES = [
    makeClass(48, { id: "a", topic: "Calculus", status: "cancelled", cancelled_by: "admin" }),
    makeClass(50, { id: "b", topic: "Physics", status: "declined", reply: "I am away that day" }),
  ];

  const renderFor = (userId: string, classes = CLASSES) => {
    mocks.from.mockReturnValue(fakeQuery({ data: classes, error: null }));
    return renderWithQueries(<ClassCalendar userId={userId} />);
  };
  const closeButton = (topic: string) => screen.queryByRole("button", { name: `Close notice: ${topic}` });
  const findCloseButton = (topic: string) => screen.findByRole("button", { name: `Close notice: ${topic}` });

  beforeEach(() => localStorage.clear());
  afterEach(() => {
    vi.restoreAllMocks();
    localStorage.clear();
  });

  it("shows a declined request with its message", async () => {
    renderFor("user-1");

    const notices = within(await screen.findByRole("region", { name: "Declined requests" }));

    expect(notices.getByText("Declined: this request was not accepted")).toBeTruthy();
    expect(notices.getByText("Physics")).toBeTruthy();
    expect(notices.getByText("I am away that day")).toBeTruthy();
  });

  it("closes only the chosen notice and moves the focus to the next one, then to the title", async () => {
    renderFor("user-1");

    fireEvent.click(await findCloseButton("Calculus"));

    expect(closeButton("Calculus")).toBeNull();
    expect(screen.queryByRole("region", { name: "Cancelled classes" })).toBeNull();
    expect(document.activeElement).toBe(closeButton("Physics"));

    fireEvent.click(closeButton("Physics")!);

    expect(closeButton("Physics")).toBeNull();
    expect(document.activeElement).toBe(screen.getByRole("heading", { name: "Your classes" }));
  });

  it("keeps a notice closed after coming back, but not for another user", async () => {
    const firstVisit = renderFor("user-1");
    fireEvent.click(await findCloseButton("Calculus"));
    firstVisit.unmount();

    const secondVisit = renderFor("user-1");
    await findCloseButton("Physics");
    expect(closeButton("Calculus")).toBeNull();
    secondVisit.unmount();

    renderFor("user-2");
    expect(await findCloseButton("Calculus")).toBeTruthy();
  });

  it("shows a new notice when the same class gets another status", async () => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(["a:declined"]));
    renderFor("user-1");

    expect(await findCloseButton("Calculus")).toBeTruthy();
  });

  it("forgets closed notices that no longer exist", async () => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(["old:cancelled", "a:cancelled"]));
    renderFor("user-1");
    await findCloseButton("Physics");

    expect(JSON.parse(localStorage.getItem(STORAGE_KEY)!)).toEqual(["a:cancelled"]);
  });

  it("forgets nothing when the classes cannot be loaded", async () => {
    const stored = JSON.stringify(["a:cancelled"]);
    localStorage.setItem(STORAGE_KEY, stored);
    mocks.from.mockReturnValue(fakeQuery({ data: null, error: { message: "Network down" } }));
    renderWithQueries(<ClassCalendar userId="user-1" />);
    await screen.findByText("Your classes could not be loaded.");

    expect(localStorage.getItem(STORAGE_KEY)).toBe(stored);
  });

  it.each(["not json", '{"a":1}', "null"])("ignores bad stored data: %s", async (stored) => {
    localStorage.setItem(STORAGE_KEY, stored);
    renderFor("user-1");

    fireEvent.click(await findCloseButton("Calculus"));

    expect(closeButton("Calculus")).toBeNull();
    expect(JSON.parse(localStorage.getItem(STORAGE_KEY)!)).toEqual(["a:cancelled"]);
  });

  it("still closes a notice when the storage is unavailable", async () => {
    const unavailable = () => {
      throw new Error("Storage is blocked");
    };
    vi.spyOn(Storage.prototype, "getItem").mockImplementation(unavailable);
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(unavailable);
    renderFor("user-1");

    fireEvent.click(await findCloseButton("Calculus"));

    expect(closeButton("Calculus")).toBeNull();
    expect(closeButton("Physics")).toBeTruthy();
  });
});

describe("cancelling as a student", () => {
  const NOW = new Date("2027-01-11T12:00:00Z");

  it.each([
    ["confirmed", "2027-01-12T12:00:01Z", "free"],
    ["confirmed", "2027-01-12T12:00:00Z", "late"], // exactly 24 hours is late in the database too
    ["confirmed", "2027-01-12T11:59:59Z", "late"],
    ["confirmed", "2027-01-11T12:00:01Z", "late"],
    ["confirmed", "2027-01-11T12:00:00Z", "closed"],
    ["pending", "2027-01-11T12:00:01Z", "free"],
    ["pending", "2027-01-11T12:00:00Z", "closed"],
    ["declined", "2027-01-20T12:00:00Z", "closed"],
    ["cancelled", "2027-01-20T12:00:00Z", "closed"],
  ] as const)("a %s class starting at %s: %s", (status, starts_at, expected) => {
    expect(cancellationRule(makeClass(0, { status, starts_at }), NOW)).toBe(expected);
  });

  const renderDetails = (classRow: ClassRow) =>
    renderWithQueries(<ClassDetailsDialog classRow={classRow} onClose={mocks.onClose} />);
  const cancelButton = () => screen.queryByRole("button", { name: "Cancel this class" });
  const click = (name: string) => fireEvent.click(screen.getByRole("button", { name }));
  const expectLateWarning = () => {
    const warning = screen.getByRole("alert").textContent;
    expect(warning).toMatch(/will be charged in full/);
    expect(warning).toMatch(/starts in less than 24 hours/);
    expect(screen.queryByRole("button", { name: "Yes, cancel" })).toBeNull();
  };
  /** Moves only the clock; timers stay real, so waitFor works as usual. */
  const passHours = (hours: number) => {
    const later = Date.now() + hours * HOUR;
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(later);
  };

  afterEach(() => void vi.useRealTimers());

  it.each([
    ["a confirmed class more than 24 hours ahead", makeClass(25)],
    ["a pending request within 24 hours", makeClass(23, { status: "pending" })],
  ])("cancels %s without mentioning a charge, after confirming", async (_name, classRow) => {
    renderDetails(classRow);

    click("Cancel this class");
    expect(screen.queryByText(/charge/i)).toBeNull();
    expect(mocks.cancelClass).not.toHaveBeenCalled();
    click("Yes, cancel");

    await waitFor(() => expect(mocks.onClose).toHaveBeenCalledTimes(1));
    expect(mocks.cancelClass.mock.calls).toEqual([
      ["cancel_class", { _class_id: "class-1", _accept_charge: false }],
    ]);
    expect(mocks.toast.mock.calls).toEqual([[{ title: "Class cancelled" }]]);
  });

  it("cancels a confirmed class within 24 hours only after the warning about the charge", async () => {
    renderDetails(makeClass(23));

    click("Cancel this class");
    expectLateWarning();
    expect(mocks.cancelClass).not.toHaveBeenCalled();
    click("Cancel and accept the charge");

    await waitFor(() => expect(mocks.onClose).toHaveBeenCalledTimes(1));
    expect(mocks.cancelClass.mock.calls).toEqual([
      ["cancel_class", { _class_id: "class-1", _accept_charge: true }],
    ]);
    expect(mocks.toast.mock.calls).toEqual([[{ title: "Class cancelled. It will be charged in full." }]]);
  });

  it("cancels nothing when the student keeps the class", () => {
    renderDetails(makeClass(23));

    click("Cancel this class");
    click("Keep class");

    expect(screen.queryByRole("alert")).toBeNull();
    expect(cancelButton()).toBeTruthy();
    expect(mocks.cancelClass).not.toHaveBeenCalled();
  });

  it("warns instead of cancelling when the limit passes while the confirmation is open", async () => {
    renderDetails(makeClass(25));
    click("Cancel this class");
    passHours(2);

    click("Yes, cancel");

    expectLateWarning();
    expect(mocks.cancelClass).not.toHaveBeenCalled();

    // The second click of a double click lands on the new button.
    fireEvent.click(screen.getByRole("button", { name: "Cancel and accept the charge" }), { detail: 2 });
    expect(mocks.cancelClass).not.toHaveBeenCalled();

    click("Cancel and accept the charge");
    await waitFor(() => expect(mocks.cancelClass).toHaveBeenCalledTimes(1));
    expect(mocks.cancelClass).toHaveBeenCalledWith("cancel_class", {
      _class_id: "class-1",
      _accept_charge: true,
    });
  });

  it("shows the warning when the database says that it is too late to cancel for free", async () => {
    mocks.cancelClass.mockResolvedValueOnce({
      data: null,
      error: {
        message:
          "This class starts in less than 24 hours, so it will be charged in full. Please confirm that you still want to cancel.",
      },
    });
    renderDetails(makeClass(25));
    click("Cancel this class");

    click("Yes, cancel");

    await screen.findByRole("alert");
    expectLateWarning();
    expect(mocks.toast).not.toHaveBeenCalled();
    expect(mocks.onClose).not.toHaveBeenCalled();

    const confirm = screen.getByRole<HTMLButtonElement>("button", { name: /^Cancel(ling|\sand)/ });
    await waitFor(() => expect(confirm.disabled).toBe(false));
    click("Cancel and accept the charge");
    await waitFor(() => expect(mocks.onClose).toHaveBeenCalledTimes(1));
    expect(mocks.cancelClass.mock.calls.map(([, args]) => args._accept_charge)).toEqual([false, true]);
  });

  it.each(["pending", "confirmed"] as const)("offers no cancelling once a %s class has started", (status) => {
    renderDetails(makeClass(-0.5, { status }));

    expect(cancelButton()).toBeNull();
    expect(screen.getByText(/can no longer be cancelled here/)).toBeTruthy();
  });

  it("does not cancel a class that starts while the warning is open", () => {
    renderDetails(makeClass(1));
    click("Cancel this class");
    passHours(2);

    click("Cancel and accept the charge");

    expect(screen.getByText(/can no longer be cancelled here/)).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Cancel and accept the charge" })).toBeNull();
    expect(cancelButton()).toBeNull();
    expect(mocks.cancelClass).not.toHaveBeenCalled();
  });

  it("shows the database error and stays open when cancelling fails", async () => {
    const message = "This class can no longer be cancelled here. Please contact us.";
    mocks.cancelClass.mockResolvedValue({ data: null, error: { message } });
    renderDetails(makeClass(25));

    fireEvent.click(cancelButton()!);
    fireEvent.click(screen.getByRole("button", { name: "Yes, cancel" }));

    await waitFor(() =>
      expect(mocks.toast).toHaveBeenCalledWith(
        expect.objectContaining({ variant: "destructive", description: message }),
      ),
    );
    expect(mocks.toast).toHaveBeenCalledTimes(1);
    expect(mocks.onClose).not.toHaveBeenCalled();
  });
});
