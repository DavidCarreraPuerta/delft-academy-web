import { beforeEach, describe, expect, it, vi } from "vitest";
import { act, render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { ProtectedRoute } from "@/pages/ProtectedRoute";

const mocks = vi.hoisted(() => ({
  getSession: vi.fn(),
  onAuthStateChange: vi.fn(),
  unsubscribe: vi.fn(),
}));

// Replaces the real client, so no Supabase connection is ever created.
vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    auth: {
      getSession: mocks.getSession,
      onAuthStateChange: mocks.onAuthStateChange,
    },
  },
}));

const SESSION = { user: { id: "user-1" } };

const renderRoute = () =>
  render(
    <MemoryRouter initialEntries={["/dashboard"]}>
      <Routes>
        <Route
          path="/dashboard"
          element={
            <ProtectedRoute>
              <p>Private content</p>
            </ProtectedRoute>
          }
        />
        <Route path="/auth" element={<p>Auth page</p>} />
      </Routes>
    </MemoryRouter>,
  );

describe("ProtectedRoute", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    mocks.getSession.mockResolvedValue({ data: { session: null } });
    mocks.onAuthStateChange.mockReturnValue({
      data: { subscription: { unsubscribe: mocks.unsubscribe } },
    });
  });

  it("shows only the loading state while the session is being checked", () => {
    mocks.getSession.mockReturnValue(new Promise(() => {}));

    renderRoute();

    expect(screen.getByText("Loading...")).toBeTruthy();
    expect(screen.queryByText("Private content")).toBeNull();
    expect(screen.queryByText("Auth page")).toBeNull();
  });

  it("redirects to /auth when there is no session", async () => {
    renderRoute();

    expect(await screen.findByText("Auth page")).toBeTruthy();
    expect(screen.queryByText("Private content")).toBeNull();
  });

  it("renders its children when there is a session", async () => {
    mocks.getSession.mockResolvedValue({ data: { session: SESSION } });

    renderRoute();

    expect(await screen.findByText("Private content")).toBeTruthy();
    expect(screen.queryByText("Auth page")).toBeNull();
  });

  it("redirects to /auth when the user signs out", async () => {
    mocks.getSession.mockResolvedValue({ data: { session: SESSION } });
    renderRoute();
    await screen.findByText("Private content");

    const onChange = mocks.onAuthStateChange.mock.calls[0][0];
    act(() => onChange("SIGNED_OUT", null));

    expect(await screen.findByText("Auth page")).toBeTruthy();
    expect(screen.queryByText("Private content")).toBeNull();
  });

  it("unsubscribes from auth changes on unmount", async () => {
    mocks.getSession.mockResolvedValue({ data: { session: SESSION } });
    const { unmount } = renderRoute();
    await screen.findByText("Private content");
    expect(mocks.unsubscribe).not.toHaveBeenCalled();

    unmount();

    expect(mocks.unsubscribe).toHaveBeenCalledTimes(1);
  });
});
