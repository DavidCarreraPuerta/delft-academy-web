import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import App from "@/App";
import { fakeQuery } from "./classTestUtils";

const mocks = vi.hoisted(() => ({ getSession: vi.fn(), from: vi.fn(), rpc: vi.fn() }));

vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    auth: {
      getSession: mocks.getSession,
      onAuthStateChange: () => ({ data: { subscription: { unsubscribe: () => {} } } }),
    },
    from: mocks.from,
    rpc: mocks.rpc,
  },
}));
vi.mock("@vercel/analytics/react", () => ({ Analytics: () => null }));
// Needs browser features that jsdom does not have.
vi.mock("@/components/enrollment/PdfViewer", () => ({ PdfViewer: () => null }));
vi.mock("@/components/layout/MainLayout", () => ({
  MainLayout: ({ children }: { children: ReactNode }) => <>{children}</>,
}));

// The real routes in App are tested; the other pages are not needed for that.
vi.mock("@/pages/Index", () => ({ default: () => <p>Home page</p> }));
vi.mock("@/pages/Auth", () => ({ default: () => <p>Auth page</p> }));
vi.mock("@/pages/StudentDashboard", () => ({ default: () => null }));
vi.mock("@/pages/Resources", () => ({ default: () => null }));
vi.mock("@/pages/VirtualEmbassy", () => ({ default: () => null }));
vi.mock("@/pages/FirstYear", () => ({ default: () => null }));
vi.mock("@/pages/BscAdmissions", () => ({ default: () => null }));
vi.mock("@/pages/Syllabus", () => ({ default: () => null }));
vi.mock("@/pages/Proctortrack", () => ({ default: () => null }));
vi.mock("@/pages/SimulatorRoute", () => ({ SimulatorRoute: () => null }));
vi.mock("@/pages/StudentOnboardingForm", () => ({ default: () => null }));

/** App keeps its query cache between tests, so each test needs its own user. */
const openAs = (path: string, userId: string | null, roles: { role: string }[] = []) => {
  mocks.getSession.mockResolvedValue({ data: { session: userId ? { user: { id: userId } } : null } });
  mocks.from.mockImplementation((table: string) =>
    fakeQuery(table === "user_roles" ? { data: roles, error: null } : { data: [], error: null, count: 0 }),
  );
  mocks.rpc.mockImplementation(() => fakeQuery({ data: [], error: null, count: 0 }));
  window.history.pushState({}, "", path);
  render(<App />);
};

// The admin pages are loaded on demand, which can take a moment.
const SLOW = { timeout: 4000 };

beforeEach(() => {
  vi.resetAllMocks();
  window.scrollTo = vi.fn();
});

describe("/admin/students", () => {
  it.each([
    ["is open to admins", "/admin/students", "admin-2"],
    ["also has the old address of the homework page", "/admin/homework", "admin-3"],
  ])("%s and is listed in the admin navigation", async (_what, path, userId) => {
    openAs(path, userId, [{ role: "admin" }]);

    expect(await screen.findByRole("heading", { name: "Student Menu" }, SLOW)).toBeTruthy();
    expect(window.location.pathname).toBe("/admin/students");
    expect(screen.getByRole("link", { name: "Student Menu" }).getAttribute("href")).toBe("/admin/students");
    expect(screen.queryByRole("link", { name: "Homework" })).toBeNull();
  });

  it.each([
    ["other users to the home page", "/admin/students?student=student-1", "student-2", "Home page"],
    ["other users from the old address", "/admin/homework", "student-3", "Home page"],
    ["signed-out visitors to /auth", "/admin/students", null, "Auth page"],
  ])("sends %s, without loading anything about students", async (_who, path, userId, page) => {
    openAs(path, userId);

    expect(await screen.findByText(page, {}, SLOW)).toBeTruthy();
    expect(mocks.rpc).not.toHaveBeenCalledWith("list_homework", expect.anything(), expect.anything());
    expect(mocks.from).not.toHaveBeenCalledWith("student_names");
    expect(mocks.from).not.toHaveBeenCalledWith("student_files");
  });
});

describe("/admin/billing", () => {
  it("is open to admins and listed in the admin navigation", async () => {
    openAs("/admin/billing", "admin-1", [{ role: "admin" }]);

    expect(await screen.findByRole("heading", { name: "Billing" }, SLOW)).toBeTruthy();
    expect(screen.getByRole("link", { name: "Billing" }).getAttribute("href")).toBe("/admin/billing");
  });

  it.each([
    ["other users to the home page", "student-1", "Home page"],
    ["signed-out visitors to /auth", null, "Auth page"],
  ])("sends %s, without loading any billing data", async (_who, userId, page) => {
    openAs("/admin/billing", userId);

    expect(await screen.findByText(page, {}, SLOW)).toBeTruthy();
    expect(mocks.from).not.toHaveBeenCalledWith("billable_classes");
  });
});
