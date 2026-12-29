import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import App from "@/App";
import { ProductPillars } from "@/components/home/ProductPillars";
import { Sidebar } from "@/components/layout/Sidebar";
import { renderWithQueries } from "./classTestUtils";

const mocks = vi.hoisted(() => ({
  getSession: vi.fn(),
  onAuthStateChange: vi.fn(),
  order: vi.fn(),
}));

// Replaces both real clients, so no Supabase connection is ever created.
const supabaseMock = vi.hoisted(() => () => ({
  supabase: {
    auth: {
      getSession: mocks.getSession,
      onAuthStateChange: mocks.onAuthStateChange,
    },
    from: () => ({ select: () => ({ order: mocks.order }) }),
  },
}));
vi.mock("@/integrations/supabase/client", supabaseMock);
vi.mock("@/lib/supabase", supabaseMock);

// Not shown on any page under test. They load react-pdf, katex and jspdf,
// which need browser features that jsdom does not have.
vi.mock("@/components/enrollment/SimulatorRoom", () => ({ SimulatorRoom: () => null }));
vi.mock("@/components/enrollment/MaterialsVault", () => ({ MaterialsVault: () => null }));
vi.mock("@vercel/analytics/react", () => ({ Analytics: () => null }));

const HOME_HEADING = /^from admission prep\s+to master's excellence$/i;

const getHomeHeading = () => screen.getByRole("heading", { name: HOME_HEADING });

// App brings its own BrowserRouter, so the start page is set through the URL.
const renderAppAt = async (path: string) => {
  window.history.pushState({}, "", path);
  render(<App />);
  await screen.findByRole("link", { name: "Syllabus" }); // footer, on every layout page
};

const hrefsOf = (links: HTMLElement[]) => links.map((link) => link.getAttribute("href"));

describe("tutor recruitment removal", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    vi.stubGlobal("scrollTo", vi.fn());
    mocks.getSession.mockResolvedValue({ data: { session: null } });
    mocks.onAuthStateChange.mockReturnValue({
      data: { subscription: { unsubscribe: () => {} } },
    });
    mocks.order.mockResolvedValue({ data: [], error: null });
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    window.history.replaceState({}, "", "/");
  });

  describe("home page", () => {
    const getJourney = () => within(getHomeHeading().closest("section")!);

    it("shows the heading and exactly three journey steps, none about tutors", async () => {
      await renderAppAt("/");

      const steps = getJourney().getAllByRole("button");

      expect(steps).toHaveLength(3);
      expect(steps[0].textContent).toContain("Applicant");
      expect(steps[1].textContent).toContain("1st Year");
      expect(steps[2].textContent).toContain("Master");
      expect(getJourney().queryByText(/tutor|talent|legacy/i)).toBeNull();
    });

    it("does not navigate when a journey step is clicked", async () => {
      await renderAppAt("/");
      // The URL alone is not enough: a step going to a removed route would be
      // redirected back to "/" and look as if nothing had happened.
      const pushState = vi.spyOn(window.history, "pushState");
      const replaceState = vi.spyOn(window.history, "replaceState");

      getJourney()
        .getAllByRole("button")
        .forEach((step) => fireEvent.click(step));

      expect(pushState).not.toHaveBeenCalled();
      expect(replaceState).not.toHaveBeenCalled();
      expect(getHomeHeading()).toBeTruthy();
    });

    it("has no link to a removed page", async () => {
      await renderAppAt("/");

      const hrefs = hrefsOf(screen.getAllByRole("link"));

      expect(hrefs).toContain("/bsc-admissions");
      expect(hrefs).not.toContain("/talent-hub");
      expect(hrefs).not.toContain("/msc-bridge");
    });
  });

  describe("product pillars", () => {
    const renderPillars = () =>
      render(
        <MemoryRouter>
          <Routes>
            <Route path="/" element={<ProductPillars />} />
            <Route path="/bsc-admissions" element={<p>Admissions page</p>} />
            <Route path="/first-year" element={<p>First year page</p>} />
          </Routes>
        </MemoryRouter>,
      );

    // The card is the closest ancestor of the title that also holds a feature.
    const getCard = (title: string, feature: string) => {
      let card: HTMLElement | null = screen.getByRole("heading", { name: title });
      while (card && !within(card).queryByText(feature)) card = card.parentElement;
      return within(card!);
    };

    it("shows the MSc pillar as information only", () => {
      renderPillars();

      const card = getCard("MSc Bridge", "Entrance Exam Training");

      expect(card.getByText(/the definitive bridge for external students/i)).toBeTruthy();
      expect(card.queryByRole("link")).toBeNull();
      expect(card.queryByRole("button")).toBeNull();
    });

    it.each([
      ["BSc Admission", "Practice Exams & Q&A", "Admissions page"],
      ["BSc Launchpad", "Academic Mentorship", "First year page"],
    ])("opens the right page from the %s pillar", (title, feature, destination) => {
      renderPillars();

      fireEvent.click(getCard(title, feature).getByRole("link", { name: /explore program/i }));

      expect(screen.getByText(destination)).toBeTruthy();
    });
  });

  it("keeps only the three remaining links in the sidebar", async () => {
    renderWithQueries(
      <MemoryRouter>
        <Sidebar />
      </MemoryRouter>,
    );

    expect(hrefsOf(await screen.findAllByRole("link"))).toEqual([
      "/resources",
      "/virtual-embassy",
      "/faq",
    ]);
  });

  it.each(["/talent-hub", "/msc-bridge"])("sends %s to the home page", async (path) => {
    await renderAppAt(path);

    expect(getHomeHeading()).toBeTruthy();
    expect(window.location.pathname).toBe("/");
  });
});
