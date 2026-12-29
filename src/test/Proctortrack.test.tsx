import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import App from "@/App";
import { fakeQuery } from "./classTestUtils";

const mocks = vi.hoisted(() => ({
  getSession: vi.fn(),
  getUser: vi.fn(),
  onAuthStateChange: vi.fn(),
  from: vi.fn(),
  rpc: vi.fn(),
  simulatorRendered: vi.fn(),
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

// They load react-pdf, katex and jspdf, which need browser features that jsdom does not have.
vi.mock("@/components/enrollment/SimulatorRoom", () => ({
  SimulatorRoom: () => {
    mocks.simulatorRendered();
    return <p>Simulator room</p>;
  },
}));
vi.mock("@/components/enrollment/MaterialsVault", () => ({ MaterialsVault: () => null }));
vi.mock("@vercel/analytics/react", () => ({ Analytics: () => null }));

// App brings its own BrowserRouter, so the start page is set through the URL.
const renderAppAt = (path: string) => {
  window.history.pushState({}, "", path);
  render(<App />);
};

const ACTIVE = { enrollment_status: "active", target_programme: "bsc-aerospace" };
const PENDING = { enrollment_status: "pending", target_programme: "bsc-aerospace" };
const OTHER_PROGRAMME = { enrollment_status: "active", target_programme: "bsc-year-1" };

// App keeps its cached answers between tests, so every test signs in a new user.
let userCount = 0;

const signIn = (profile: object | null, error: { message: string } | null = null) => {
  userCount += 1;
  mocks.getSession.mockResolvedValue({ data: { session: { user: { id: `user-${userCount}` } } } });
  const profiles = fakeQuery({ data: profile, error });
  mocks.from.mockImplementation((table: string) =>
    table === "profiles" ? profiles : fakeQuery({ data: [], error: null }),
  );
  return profiles;
};

const signInActiveStudent = () => signIn(ACTIVE);

/** Signs in a user whose status stays unknown until the returned function is called. */
const signInWithSlowLookup = () => {
  let finish!: (result: unknown) => void;
  const profiles = signIn(null);
  profiles.single.mockReturnValue(new Promise((resolve) => { finish = resolve; }));
  return { profiles, finish: (profile: object) => finish({ data: profile, error: null }) };
};

const findIntro = () => screen.findByRole("heading", { level: 2, name: "Proctortrack Simulator" });
const queryLaunchButton = () => screen.queryByRole("button", { name: "Launch Simulator Now" });
const queryEnrolButton = () => screen.queryByRole("button", { name: /enrol to unlock|get started now/i });

// Lets the answers that were already requested reach the page.
const settle = () => act(() => new Promise<void>((resolve) => setTimeout(resolve, 20)));

beforeEach(() => {
  vi.resetAllMocks();
  vi.stubGlobal("scrollTo", vi.fn());
  mocks.getSession.mockResolvedValue({ data: { session: null } });
  mocks.getUser.mockResolvedValue({ data: { user: null } });
  mocks.rpc.mockResolvedValue({ data: [], error: null });
  mocks.onAuthStateChange.mockReturnValue({ data: { subscription: { unsubscribe: () => {} } } });
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  window.history.replaceState({}, "", "/");
});

describe("the header shared by the admission pages", () => {
  const PAGES = [
    ["/syllabus", "Syllabus, Notes & Homework"],
    ["/exam-exercises", "Exam Exercises"],
    ["/proctortrack", "Proctortrack Simulator"],
  ];

  it.each(PAGES)("links to all three pages on %s, marks it, and leads back", async (path, current) => {
    renderAppAt(path);

    const links = within(await screen.findByRole("navigation", { name: "Study materials" })).getAllByRole("link");
    expect(links.map((link) => [link.getAttribute("href"), link.textContent])).toEqual(PAGES);
    expect(links.filter((link) => link.getAttribute("aria-current") === "page").map((link) => link.textContent)).toEqual(
      [current],
    );
    expect(screen.getByRole("link", { name: "Back to Admission Prep" }).getAttribute("href")).toBe("/bsc-admissions");
  });
});

describe("Proctortrack page", () => {
  it("opens from an active student's Admission Prep card; that page no longer shows the intro", async () => {
    signInActiveStudent();
    renderAppAt("/bsc-admissions");
    // The cards only work once the enrollment status is known.
    await screen.findByRole("heading", { name: "Your classes" });
    expect(queryLaunchButton()).toBeNull();

    fireEvent.click(screen.getByRole("heading", { level: 4, name: "Proctortrack Simulator" }));

    expect(await findIntro()).toBeTruthy();
    expect(window.location.pathname).toBe("/proctortrack");
  });

  it("shows a signed-out visitor the intro, a way back and a login button instead of the launch button", async () => {
    renderAppAt("/proctortrack");

    expect(await findIntro()).toBeTruthy();
    expect(document.title).toContain("Proctortrack Simulator");
    expect(screen.queryByText("Full Access Granted")).toBeNull();
    expect(
      screen.getByRole("link", { name: "Back to Admission Prep" }).getAttribute("href"),
    ).toBe("/bsc-admissions");

    const loginButton = await screen.findByRole("button", { name: "Get Started Now" });
    expect(screen.getByText("The simulator is for enrolled students")).toBeTruthy();
    expect(queryLaunchButton()).toBeNull();
    fireEvent.click(loginButton);
    expect(window.location.pathname).toBe("/auth");
  });

  it.each([
    ["a pending student", PENDING, null],
    ["an active student of another programme", OTHER_PROGRAMME, null],
    ["a student whose lookup fails", null, { message: "Denied" }],
  ])("shows %s the enrol button instead of the launch button", async (_who, profile, error) => {
    signIn(profile, error);
    renderAppAt("/proctortrack");

    const enrolButton = await screen.findByRole("button", { name: "Enrol to Unlock" });
    expect(queryLaunchButton()).toBeNull();
    expect(screen.queryByText("Full Access Granted")).toBeNull();

    fireEvent.click(enrolButton);
    // Onboarding itself sends users who already chose a programme on to the dashboard.
    await waitFor(() => expect(window.location.pathname).toMatch(/^\/(onboarding|dashboard)$/));
  });

  it("lets an active admission student launch the simulator", async () => {
    signInActiveStudent();
    renderAppAt("/proctortrack");

    expect(await screen.findByText("Full Access Granted")).toBeTruthy();
    expect(queryEnrolButton()).toBeNull();
    fireEvent.click(queryLaunchButton()!);

    expect(await screen.findByText("Simulator room")).toBeTruthy();
    expect(window.location.pathname).toBe("/simulator");
    expect(screen.queryByRole("navigation", { name: "Study materials" })).toBeNull();
  });

  it("shows neither button while the status loads", async () => {
    const { profiles, finish } = signInWithSlowLookup();
    renderAppAt("/proctortrack");
    await waitFor(() => expect(profiles.single).toHaveBeenCalled());
    await settle();

    expect(screen.getByRole("status", { name: "Checking your access" })).toBeTruthy();
    expect(queryLaunchButton()).toBeNull();
    expect(queryEnrolButton()).toBeNull();

    finish(ACTIVE);
    expect(await screen.findByText("Full Access Granted")).toBeTruthy();
    expect(screen.queryByRole("status", { name: "Checking your access" })).toBeNull();
  });

  it("names the date of the next exam", async () => {
    vi.useFakeTimers({ toFake: ["Date"], now: new Date(2027, 0, 5) });
    renderAppAt("/proctortrack");

    expect(await screen.findByText("Mission Briefing for the 10th of March")).toBeTruthy();
  });

  it("is where the footer link goes", async () => {
    renderAppAt("/faq");

    const link = await screen.findByRole("link", { name: "Proctortrack - Exam Simulation" });
    expect(link.getAttribute("href")).toBe("/proctortrack");
  });
});

describe("access to the simulator", () => {
  /** The dashboard shows the simulator when it is asked for in the navigation state. */
  const renderDashboardSimulator = () => {
    window.history.pushState({ usr: { section: "simulator" }, key: "test", idx: 0 }, "", "/dashboard");
    render(<App />);
  };

  const ENTRANCES: [string, () => void][] = [
    ["/simulator", () => renderAppAt("/simulator")],
    ["the dashboard", renderDashboardSimulator],
  ];

  const expectInformationPage = async () => {
    expect(await findIntro()).toBeTruthy();
    await settle();
    expect(window.location.pathname).toBe("/proctortrack");
    expect(mocks.simulatorRendered).not.toHaveBeenCalled();
  };

  describe.each(ENTRANCES)("through %s", (_entrance, open) => {
    it("is given to an active admission student", async () => {
      signInActiveStudent();
      open();

      expect(await screen.findByText("Simulator room")).toBeTruthy();
    });

    it.each([
      ["a pending student", PENDING, null],
      ["an active student of another programme", OTHER_PROGRAMME, null],
      ["a user without a profile", null, null],
      ["a student whose lookup returns an error", null, { message: "Denied" }],
    ])("is refused to %s", async (_who, profile, error) => {
      signIn(profile, error);
      open();

      await expectInformationPage();
    });

    it("is refused when the lookup fails", async () => {
      signIn(ACTIVE).single.mockRejectedValue(new Error("offline"));
      open();

      await expectInformationPage();
    });

    it("waits for the status before the simulator is mounted", async () => {
      const { profiles, finish } = signInWithSlowLookup();
      open();
      await waitFor(() => expect(profiles.single).toHaveBeenCalled());
      await settle();

      expect(screen.getByText("Loading...")).toBeTruthy();
      expect(mocks.simulatorRendered).not.toHaveBeenCalled();

      finish(ACTIVE);
      expect(await screen.findByText("Simulator room")).toBeTruthy();
    });
  });

  it("is refused to a signed-out visitor, without a lookup", async () => {
    renderAppAt("/simulator");

    await expectInformationPage();
    expect(mocks.from).not.toHaveBeenCalled();
  });

  it("ends when the student signs out", async () => {
    signInActiveStudent();
    renderAppAt("/simulator");
    await screen.findByText("Simulator room");

    act(() => mocks.onAuthStateChange.mock.calls.forEach(([onChange]) => onChange("SIGNED_OUT", null)));

    expect(await findIntro()).toBeTruthy();
    expect(screen.queryByText("Simulator room")).toBeNull();
  });
});
