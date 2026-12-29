import { beforeEach, describe, expect, it, vi } from "vitest";
import { act, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { AdminRoute } from "@/pages/AdminRoute";
import { fakeQuery, renderWithQueries } from "./classTestUtils";

const mocks = vi.hoisted(() => ({
  getSession: vi.fn(),
  onAuthStateChange: vi.fn(),
  from: vi.fn(),
}));

// Replaces the real client, so no Supabase connection is ever created.
vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    auth: { getSession: mocks.getSession, onAuthStateChange: mocks.onAuthStateChange },
    from: mocks.from,
  },
}));

const ADMIN = { data: [{ role: "admin" }], error: null };

const renderRoute = () =>
  renderWithQueries(
    <MemoryRouter initialEntries={["/manage-classes"]}>
      <Routes>
        <Route
          path="/manage-classes"
          element={
            <AdminRoute>
              <p>Admin content</p>
            </AdminRoute>
          }
        />
        <Route path="/auth" element={<p>Auth page</p>} />
        <Route path="/" element={<p>Home page</p>} />
      </Routes>
    </MemoryRouter>,
  );

describe("AdminRoute", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    mocks.getSession.mockResolvedValue({ data: { session: { user: { id: "user-1" } } } });
    mocks.onAuthStateChange.mockReturnValue({ data: { subscription: { unsubscribe: () => {} } } });
  });

  it("sends a signed-out visitor to /auth without checking roles", async () => {
    mocks.getSession.mockResolvedValue({ data: { session: null } });

    renderRoute();

    expect(await screen.findByText("Auth page")).toBeTruthy();
    expect(mocks.from).not.toHaveBeenCalled();
  });

  it("shows the page to an admin, after checking that user's own role", async () => {
    const roles = fakeQuery(ADMIN);
    mocks.from.mockReturnValue(roles);

    renderRoute();

    expect(await screen.findByText("Admin content")).toBeTruthy();
    expect(mocks.from).toHaveBeenCalledWith("user_roles");
    expect(roles.eq).toHaveBeenCalledWith("user_id", "user-1");
    expect(roles.eq).toHaveBeenCalledWith("role", "admin");
  });

  it("shows only the loading state while the role is being checked", async () => {
    const pending = fakeQuery(ADMIN);
    pending.then = () => {}; // never answers
    mocks.from.mockReturnValue(pending);

    renderRoute();
    await act(() => new Promise<void>((resolve) => setTimeout(resolve, 0)));

    expect(mocks.from).toHaveBeenCalled();
    expect(screen.getByText("Loading...")).toBeTruthy();
    expect(screen.queryByText("Admin content")).toBeNull();
  });

  it.each([
    ["the user is not an admin", () => fakeQuery({ data: [], error: null })],
    ["the role check returns an error", () => fakeQuery({ data: null, error: { message: "Denied" } })],
    [
      "the role check fails",
      () => {
        throw new Error("Network down");
      },
    ],
  ])("sends the user to the home page when %s", async (_case, answer) => {
    mocks.from.mockImplementation(answer);

    renderRoute();

    expect(await screen.findByText("Home page")).toBeTruthy();
    expect(screen.queryByText("Admin content")).toBeNull();
  });

  it("sends an admin who signs out to /auth", async () => {
    mocks.from.mockReturnValue(fakeQuery(ADMIN));
    renderRoute();
    await screen.findByText("Admin content");

    const onChange = mocks.onAuthStateChange.mock.calls[0][0];
    act(() => onChange("SIGNED_OUT", null));

    expect(await screen.findByText("Auth page")).toBeTruthy();
    expect(screen.queryByText("Admin content")).toBeNull();
  });
});
