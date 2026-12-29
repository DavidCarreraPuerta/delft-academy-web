import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, fireEvent, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import BscAdmissions from "@/pages/BscAdmissions";
import { fakeQuery, renderWithQueries } from "./classTestUtils";

const mocks = vi.hoisted(() => ({
  getSession: vi.fn(),
  getUser: vi.fn(),
  onAuthStateChange: vi.fn(),
  from: vi.fn(),
  rpc: vi.fn(),
}));

// Replaces both real clients, so no Supabase connection is ever created.
const supabaseMock = vi.hoisted(() => () => ({
  supabase: {
    auth: {
      getSession: mocks.getSession,
      getUser: mocks.getUser,
      onAuthStateChange: mocks.onAuthStateChange,
    },
    from: mocks.from,
    rpc: mocks.rpc,
  },
}));
vi.mock("@/integrations/supabase/client", supabaseMock);
vi.mock("@/lib/supabase", supabaseMock);

const SESSION = { user: { id: "user-1" } };
const ACTIVE = { enrollment_status: "active", target_programme: "bsc-aerospace" };
const PENDING = { enrollment_status: "pending", target_programme: "bsc-aerospace" };

const CARDS = [
  ["Syllabus Summaries, Class Notes & Homework", "Syllabus page"],
  ["Exam Exercises", "Exam Exercises page"],
  ["Proctortrack Simulator", "Proctortrack page"],
];

const answerWithProfile = (profile: object | null) => {
  const profiles = fakeQuery({ data: profile, error: null });
  mocks.from.mockImplementation((table: string) =>
    table === "profiles" ? profiles : fakeQuery({ data: [], error: null }),
  );
  return profiles;
};

const signOut = () => {
  mocks.getSession.mockResolvedValue({ data: { session: null } });
  answerWithProfile(null);
};

const renderPage = () =>
  renderWithQueries(
    <MemoryRouter initialEntries={["/bsc-admissions"]}>
      <Routes>
        <Route path="/bsc-admissions" element={<BscAdmissions />} />
        <Route path="/auth" element={<p>Login page</p>} />
        <Route path="/onboarding" element={<p>Onboarding page</p>} />
        <Route path="/syllabus" element={<p>Syllabus page</p>} />
        <Route path="/exam-exercises" element={<p>Exam Exercises page</p>} />
        <Route path="/proctortrack" element={<p>Proctortrack page</p>} />
      </Routes>
    </MemoryRouter>,
  );

// Lets the answers that were already requested reach the page.
const settle = () => act(() => new Promise<void>((resolve) => setTimeout(resolve, 0)));

const expectNoCalendar = () => {
  expect(screen.getByRole("heading", { name: "Exam Exercises" })).toBeTruthy();
  expect(screen.queryByRole("heading", { name: "Your classes" })).toBeNull();
  expect(mocks.from).not.toHaveBeenCalledWith("classes");
  expect(mocks.rpc).not.toHaveBeenCalled();
};

const HERO = { name: /guarantee your/i };
const LOCKED_BOOKING = { name: "Class booking is for enrolled students" };

const expectNothingLocked = () => {
  expect(screen.queryByRole("heading", HERO)).toBeNull();
  expect(screen.queryByRole("heading", LOCKED_BOOKING)).toBeNull();
  expect(screen.queryByText(/enrol to unlock/i)).toBeNull();
};

beforeEach(() => {
  vi.resetAllMocks();
  mocks.getSession.mockResolvedValue({ data: { session: SESSION } });
  mocks.getUser.mockResolvedValue({ data: { user: null } });
  mocks.onAuthStateChange.mockReturnValue({ data: { subscription: { unsubscribe: () => {} } } });
  mocks.rpc.mockResolvedValue({ data: [], error: null });
});

describe("booking classes on the Admission Prep page", () => {
  it("is shown to an active admission student, with only their own classes requested", async () => {
    const classes = fakeQuery({ data: [], error: null });
    const profiles = fakeQuery({ data: ACTIVE, error: null });
    mocks.from.mockImplementation((table: string) => (table === "classes" ? classes : profiles));

    renderPage();

    expect(await screen.findByRole("heading", { name: "Your classes" })).toBeTruthy();
    await waitFor(() => expect(classes.eq).toHaveBeenCalledWith("student_id", "user-1"));
    expect(await screen.findByText(/no open times at the moment/i)).toBeTruthy();
    expect(mocks.rpc.mock.calls.map(([name]) => name)).toEqual(["get_open_times"]);
  });

  it("is hidden from a signed-out visitor", async () => {
    signOut();

    renderPage();
    await settle();

    expectNoCalendar();
  });

  it.each([
    ["a pending student", PENDING],
    ["an active student of another programme", { enrollment_status: "active", target_programme: "other" }],
    ["a user without a profile", null],
  ])("is hidden from %s", async (_who, profile) => {
    const profiles = answerWithProfile(profile);

    renderPage();
    await waitFor(() => expect(profiles.single).toHaveBeenCalled());
    await settle();

    expectNoCalendar();
  });
});

describe("the Admission Prep page for visitors who are not active students", () => {
  // The first button is in the top block, the second one in the locked booking preview.
  it.each([0, 1])("sends a signed-out visitor to the login page (button %i)", async (index) => {
    signOut();

    renderPage();

    expect(await screen.findByRole("heading", HERO)).toBeTruthy();
    expect(screen.getByRole("heading", LOCKED_BOOKING)).toBeTruthy();
    const buttons = screen.getAllByRole("button", { name: "Get Started Now" });
    expect(buttons).toHaveLength(2);
    fireEvent.click(buttons[index]);
    expect(screen.getByText("Login page")).toBeTruthy();
  });

  it.each([0, 1])("sends a pending student to onboarding (button %i)", async (index) => {
    answerWithProfile(PENDING);

    renderPage();

    expect(await screen.findByRole("heading", HERO)).toBeTruthy();
    expect(screen.getByRole("heading", LOCKED_BOOKING)).toBeTruthy();
    const buttons = screen.getAllByRole("button", { name: "Enrol to Unlock" });
    expect(buttons).toHaveLength(2);
    fireEvent.click(buttons[index]);
    expect(screen.getByText("Onboarding page")).toBeTruthy();
  });

  it("locks the three cards, so that clicking them does nothing", async () => {
    signOut();

    renderPage();
    await screen.findByRole("heading", HERO);

    expect(screen.getAllByText("Enrol to unlock")).toHaveLength(3);
    for (const [title] of CARDS) {
      const card = screen.getByRole("group", { name: title });
      expect(card.getAttribute("aria-disabled")).toBe("true");
      fireEvent.click(card);
      expect(screen.getByRole("heading", HERO)).toBeTruthy();
    }
  });

  it("is also what a student sees when the profile lookup fails", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    answerWithProfile(null).single.mockRejectedValue(new Error("offline"));

    renderPage();

    expect(await screen.findByRole("heading", HERO)).toBeTruthy();
    expectNoCalendar();
  });
});

describe("the exam countdown", () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it.each([
    [new Date(2027, 2, 8, 23, 30), "2 Days until Entrance Exam"],
    [new Date(2027, 2, 10, 18, 0), "0 Days until Entrance Exam"],
    [new Date(2027, 2, 11, 0, 0), "363 Days until Entrance Exam"],
  ])("counts calendar days (%s)", async (now, text) => {
    vi.useFakeTimers({ toFake: ["Date"], now });
    signOut();

    renderPage();

    expect(await screen.findByText(text)).toBeTruthy();
  });
});

describe("the Admission Prep page for active students", () => {
  it("never shows the top block or anything locked, not even while the status loads", async () => {
    let finishLookup!: (result: unknown) => void;
    const profiles = answerWithProfile(null);
    profiles.single.mockReturnValue(new Promise((resolve) => { finishLookup = resolve; }));

    renderPage();
    expectNothingLocked();
    await waitFor(() => expect(profiles.single).toHaveBeenCalled());
    await settle();
    expectNothingLocked();

    finishLookup({ data: ACTIVE, error: null });

    expect(await screen.findByRole("heading", { name: "Your classes" })).toBeTruthy();
    expectNothingLocked();
  });

  it.each(CARDS)("opens the right page from the %s card", async (title, destination) => {
    answerWithProfile(ACTIVE);

    renderPage();
    await screen.findByRole("heading", { name: "Your classes" });
    fireEvent.click(screen.getByRole("heading", { name: title }));

    expect(screen.getByText(destination)).toBeTruthy();
  });
});

describe("removed Admission Prep blocks", () => {
  it.each([
    ["an active", ACTIVE],
    ["a pending", PENDING],
  ])("are not shown to %s student", async (_who, profile) => {
    const profiles = answerWithProfile(profile);

    renderPage();
    await waitFor(() => expect(profiles.single).toHaveBeenCalled());
    await settle();

    expect(screen.queryByText(/1:1 coaching|don't leave your/i)).toBeNull();
    expect(screen.queryByText(/slots full|rank in the top 440|active enrollment 2026/i)).toBeNull();
  });
});
