import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import Auth from "@/pages/Auth";

const mocks = vi.hoisted(() => ({
  signInWithPassword: vi.fn(),
  signUp: vi.fn(),
  from: vi.fn(),
  eq: vi.fn(),
  maybeSingle: vi.fn(),
  upsert: vi.fn(),
  toast: vi.fn(),
  fetch: vi.fn(),
}));

// Replaces the real client, so no Supabase connection is ever created.
vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    auth: {
      signInWithPassword: mocks.signInWithPassword,
      signUp: mocks.signUp,
    },
    from: mocks.from,
  },
}));

vi.mock("@/hooks/use-toast", () => ({
  useToast: () => ({ toast: mocks.toast }),
}));

const EMAIL = "student@example.com";
const PASSWORD = "test-password";

const renderAuth = () =>
  render(
    <MemoryRouter initialEntries={["/auth"]}>
      <Routes>
        <Route path="/auth" element={<Auth />} />
        <Route path="/" element={<p>Home page</p>} />
        <Route path="/onboarding" element={<p>Onboarding page</p>} />
        <Route path="/dashboard" element={<p>Dashboard page</p>} />
      </Routes>
    </MemoryRouter>,
  );

const fillCredentials = () => {
  fireEvent.change(screen.getByLabelText("Email"), { target: { value: EMAIL } });
  fireEvent.change(screen.getByLabelText("Password"), { target: { value: PASSWORD } });
};

const logIn = () => {
  fillCredentials();
  fireEvent.click(screen.getByRole("button", { name: "LOGIN" }));
};

const completeSignUpStep1 = async () => {
  fireEvent.click(screen.getByRole("button", { name: /sign up/i }));
  fireEvent.change(screen.getByLabelText("First Name"), { target: { value: "Test" } });
  fillCredentials();
  fireEvent.click(screen.getByRole("button", { name: "NEXT" }));
  return screen.findByRole("button", { name: /request free strategy call/i });
};

// Submits the form directly: these tests cover error handling, not the
// dropdowns or the disabled state of the submit button.
const submitSignUpStep2 = async () => {
  const button = await completeSignUpStep1();
  fireEvent.submit(button.closest("form")!);
};

const expectErrorToast = (title: string, description: string) =>
  waitFor(() =>
    expect(mocks.toast).toHaveBeenCalledWith({ title, description, variant: "destructive" }),
  );

describe("Auth", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    vi.stubGlobal("fetch", mocks.fetch);

    mocks.from.mockReturnValue({
      select: () => ({ eq: mocks.eq }),
      upsert: mocks.upsert,
    });
    mocks.eq.mockReturnValue({ maybeSingle: mocks.maybeSingle });
    mocks.maybeSingle.mockResolvedValue({ data: null, error: null });
    mocks.upsert.mockResolvedValue({ error: null });
    mocks.signInWithPassword.mockResolvedValue({ data: { user: { id: "user-1" } }, error: null });
    mocks.signUp.mockResolvedValue({ data: { user: { id: "user-1" } }, error: null });
    mocks.fetch.mockResolvedValue({ ok: true });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  describe("login", () => {
    it("goes to the home page when the profile has a target programme", async () => {
      mocks.maybeSingle.mockResolvedValue({
        data: { target_programme: "bsc-aerospace" },
        error: null,
      });
      renderAuth();

      logIn();

      expect(await screen.findByText("Home page")).toBeTruthy();
      expect(mocks.signInWithPassword).toHaveBeenCalledWith({ email: EMAIL, password: PASSWORD });
      expect(mocks.from).toHaveBeenCalledWith("profiles");
      expect(mocks.eq).toHaveBeenCalledWith("user_id", "user-1");
      expect(mocks.toast).not.toHaveBeenCalled();
    });

    it.each([
      ["there is no profile", null],
      ["the profile has no target programme", { target_programme: null }],
    ])("goes to onboarding when %s", async (_case, profile) => {
      mocks.maybeSingle.mockResolvedValue({ data: profile, error: null });
      renderAuth();

      logIn();

      expect(await screen.findByText("Onboarding page")).toBeTruthy();
    });

    it("shows a toast and stays on the page when the credentials are rejected", async () => {
      mocks.signInWithPassword.mockResolvedValue({
        data: { user: null },
        error: new Error("Invalid login credentials"),
      });
      renderAuth();

      logIn();

      await expectErrorToast("Error", "Invalid login credentials");
      // The button returns to "LOGIN" once loading ends, so the user can retry.
      expect(await screen.findByRole("button", { name: "LOGIN" })).toBeTruthy();
      expect(mocks.from).not.toHaveBeenCalled();
    });
  });

  describe("sign-up", () => {
    it("moves from step 1 to step 2 without creating an account", async () => {
      renderAuth();

      await completeSignUpStep1();

      expect(mocks.signUp).not.toHaveBeenCalled();
      expect(mocks.signInWithPassword).not.toHaveBeenCalled();
      expect(mocks.from).not.toHaveBeenCalled();
      expect(mocks.fetch).not.toHaveBeenCalled();
    });

    it("shows a toast and saves nothing when account creation fails", async () => {
      mocks.signUp.mockResolvedValue({
        data: { user: null },
        error: new Error("User already registered"),
      });
      renderAuth();

      await submitSignUpStep2();

      await expectErrorToast("Registration Error", "User already registered");
      expect(mocks.upsert).not.toHaveBeenCalled();
      expect(mocks.fetch).not.toHaveBeenCalled();
    });

    it("shows a toast and sends no lead when saving the profile fails", async () => {
      mocks.upsert.mockResolvedValue({ error: new Error("Profile not saved") });
      renderAuth();

      await submitSignUpStep2();

      await expectErrorToast("Registration Error", "Profile not saved");
      expect(mocks.fetch).not.toHaveBeenCalled();
    });

    it("shows a toast when the lead request fails", async () => {
      mocks.fetch.mockRejectedValue(new Error("Network down"));
      renderAuth();

      await submitSignUpStep2();

      await expectErrorToast("Registration Error", "Network down");
    });
  });
});
