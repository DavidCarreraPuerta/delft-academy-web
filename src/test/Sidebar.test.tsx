import { beforeEach, describe, expect, it, vi } from "vitest";
import { act, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { Sidebar } from "@/components/layout/Sidebar";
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

const renderSidebar = () =>
  renderWithQueries(
    <MemoryRouter>
      <Sidebar />
    </MemoryRouter>,
  );

const queryAdminLink = () => screen.queryByRole("link", { name: "Admin area" });

// Lets the answers that were already requested reach the sidebar.
const settle = () => act(() => new Promise<void>((resolve) => setTimeout(resolve, 20)));

describe("admin link in the sidebar", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    mocks.getSession.mockResolvedValue({ data: { session: { user: { id: "user-1" } } } });
    mocks.onAuthStateChange.mockReturnValue({ data: { subscription: { unsubscribe: () => {} } } });
  });

  it("is the last link, after FAQ, for an admin", async () => {
    mocks.from.mockReturnValue(fakeQuery(ADMIN));

    renderSidebar();
    await screen.findByRole("link", { name: "Admin area" });

    expect(screen.getAllByRole("link").map((link) => link.getAttribute("href"))).toEqual([
      "/resources",
      "/virtual-embassy",
      "/faq",
      "/admin",
    ]);
  });

  it("is hidden from a signed-out visitor, without checking roles", async () => {
    mocks.getSession.mockResolvedValue({ data: { session: null } });

    renderSidebar();
    await settle();

    expect(queryAdminLink()).toBeNull();
    expect(mocks.from).not.toHaveBeenCalled();
  });

  it.each([
    ["the user is not an admin", { data: [], error: null }],
    ["the role check fails", { data: null, error: { message: "Denied" } }],
  ])("is hidden when %s", async (_case, answer) => {
    mocks.from.mockReturnValue(fakeQuery(answer));

    renderSidebar();
    expect(queryAdminLink()).toBeNull();
    await waitFor(() => expect(mocks.from).toHaveBeenCalledWith("user_roles"));
    await settle();

    expect(queryAdminLink()).toBeNull();
  });

  it("disappears at once when another user signs in", async () => {
    mocks.from.mockReturnValueOnce(fakeQuery(ADMIN)).mockReturnValue(fakeQuery({ data: [], error: null }));
    renderSidebar();
    await screen.findByRole("link", { name: "Admin area" });

    const onChange = mocks.onAuthStateChange.mock.calls[0][0];
    act(() => onChange("SIGNED_IN", { user: { id: "user-2" } }));
    expect(queryAdminLink()).toBeNull();

    await settle();
    expect(queryAdminLink()).toBeNull();
  });
});
