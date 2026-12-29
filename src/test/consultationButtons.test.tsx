import { beforeEach, describe, expect, it, vi } from "vitest";
import { act, fireEvent, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import FAQ from "@/pages/FAQ";
import FirstYear from "@/pages/FirstYear";
import Index from "@/pages/Index";
import { fakeQuery, renderWithQueries } from "./classTestUtils";

const mocks = vi.hoisted(() => ({
  getSession: vi.fn(),
  getUser: vi.fn(),
  onAuthStateChange: vi.fn(),
  from: vi.fn(),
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
  },
}));
vi.mock("@/integrations/supabase/client", supabaseMock);
vi.mock("@/lib/supabase", supabaseMock);

const SESSION = { user: { id: "user-1" } };
const ACTIVE_ADMISSION = { enrollment_status: "active", target_programme: "bsc-aerospace" };
const ACTIVE_YEAR_1 = { enrollment_status: "active", target_programme: "bsc-year-1" };
const PENDING = { enrollment_status: "pending", target_programme: "bsc-aerospace" };

const answerWithProfile = (profile: object | null) => {
  const profiles = fakeQuery({ data: profile, error: null });
  mocks.from.mockImplementation((table: string) =>
    table === "profiles" ? profiles : fakeQuery({ data: [], error: null }),
  );
  return profiles;
};

const renderAt = (path: string) =>
  renderWithQueries(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/" element={<Index />} />
        <Route path="/faq" element={<FAQ />} />
        <Route path="/first-year" element={<FirstYear />} />
        <Route path="/auth" element={<p>Login page</p>} />
        <Route path="/onboarding" element={<p>Onboarding page</p>} />
      </Routes>
    </MemoryRouter>,
  );

const CONSULTATION = /^book( a)? free consultation/i;
const queryConsultations = () => screen.queryAllByText(CONSULTATION);
const queryFirstYearButton = () =>
  screen.queryByRole("button", { name: /^(get started now|enrol to unlock training)$/i });

// Lets the answers that were already requested reach the page.
const settle = () => act(() => new Promise<void>((resolve) => setTimeout(resolve, 20)));

// The page's own button comes first, the floating button last.
const BUTTONS: [string, string, number, number][] = [
  ["the home page section", "/", 0, 2],
  ["the floating button", "/", 1, 2],
  ["the FAQ block", "/faq", 0, 2],
];

beforeEach(() => {
  vi.resetAllMocks();
  mocks.getSession.mockResolvedValue({ data: { session: SESSION } });
  mocks.getUser.mockResolvedValue({ data: { user: null } });
  mocks.onAuthStateChange.mockReturnValue({ data: { subscription: { unsubscribe: () => {} } } });
  answerWithProfile(null);
});

describe("consultation buttons for visitors who are not active students", () => {
  const openConsultation = async (path: string, index: number, count: number) => {
    renderAt(path);
    await waitFor(() => expect(queryConsultations()).toHaveLength(count));
    fireEvent.click(queryConsultations()[index]);
  };

  it.each(BUTTONS)("%s sends a signed-out visitor to the login page", async (_name, path, index, count) => {
    mocks.getSession.mockResolvedValue({ data: { session: null } });

    await openConsultation(path, index, count);

    expect(screen.getByText("Login page")).toBeTruthy();
  });

  it.each(BUTTONS)("%s sends a pending student to onboarding", async (_name, path, index, count) => {
    answerWithProfile(PENDING);

    await openConsultation(path, index, count);

    expect(screen.getByText("Onboarding page")).toBeTruthy();
  });

  it("are also shown when the lookup fails", async () => {
    answerWithProfile(null).single.mockRejectedValue(new Error("offline"));

    await openConsultation("/faq", 0, 2);

    expect(screen.getByText("Onboarding page")).toBeTruthy();
  });

  it.each([
    ["a signed-out visitor", null, "Get Started Now", "Login page"],
    ["a pending student", SESSION, "Enrol to Unlock Training", "Onboarding page"],
  ])("the First Year button works for %s", async (_who, session, name, destination) => {
    mocks.getSession.mockResolvedValue({ data: { session } });
    answerWithProfile(PENDING);
    renderAt("/first-year");

    fireEvent.click(await screen.findByRole("button", { name }));

    expect(screen.getByText(destination)).toBeTruthy();
  });
});

describe("consultation buttons for active students", () => {
  const cases = ["/", "/faq", "/first-year"].flatMap((path) => [
    { path, profile: ACTIVE_ADMISSION },
    { path, profile: ACTIVE_YEAR_1 },
  ]);

  it.each(cases)(
    "never appear on $path for $profile.target_programme, not even while the status loads",
    async ({ path, profile }) => {
      let finishLookup!: (result: unknown) => void;
      const profiles = answerWithProfile(null);
      profiles.single.mockReturnValue(new Promise((resolve) => { finishLookup = resolve; }));
      const expectNone = () => {
        expect(queryConsultations()).toHaveLength(0);
        expect(queryFirstYearButton()).toBeNull();
        expect(screen.queryByText(/still have doubts|ready to start your/i)).toBeNull();
      };

      renderAt(path);
      expectNone();
      await waitFor(() => expect(profiles.single).toHaveBeenCalled());
      await settle();
      expectNone();

      finishLookup({ data: profile, error: null });
      await settle();
      expectNone();
    },
  );

  it("leave the First Year student's own support button in place", async () => {
    answerWithProfile(ACTIVE_YEAR_1);

    renderAt("/first-year");

    expect(await screen.findByRole("button", { name: "Secure Support" })).toBeTruthy();
  });
});

it("follows signing out and in again", async () => {
  answerWithProfile(ACTIVE_ADMISSION);
  renderAt("/faq");
  await settle();
  expect(queryConsultations()).toHaveLength(0);
  const changeSession = (event: string, session: object | null) =>
    act(() => mocks.onAuthStateChange.mock.calls.forEach(([onChange]) => onChange(event, session)));

  changeSession("SIGNED_OUT", null);
  expect(queryConsultations()).toHaveLength(2);

  changeSession("SIGNED_IN", { user: { id: "user-2" } });
  expect(queryConsultations()).toHaveLength(0);
  await settle();
  expect(queryConsultations()).toHaveLength(0);
});

it("needs only one status lookup for the whole page", async () => {
  const profiles = answerWithProfile(PENDING);

  renderAt("/");
  await waitFor(() => expect(queryConsultations()).toHaveLength(2));

  expect(profiles.single).toHaveBeenCalledTimes(1);
});
