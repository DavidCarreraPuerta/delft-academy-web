import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import App from "@/App";
import { MaterialsVault, type MaterialsView } from "@/components/enrollment/MaterialsVault";
import { fakeQuery, renderWithQueries } from "./classTestUtils";

const mocks = vi.hoisted(() => ({
  getSession: vi.fn(),
  onAuthStateChange: vi.fn(),
  from: vi.fn(),
  bucket: vi.fn(),
  createSignedUrl: vi.fn(),
  toast: { error: vi.fn(), custom: vi.fn() },
}));

// Replaces both real clients, so no Supabase connection is ever created.
const supabaseMock = vi.hoisted(() => () => ({
  supabase: {
    auth: { getSession: mocks.getSession, onAuthStateChange: mocks.onAuthStateChange },
    from: mocks.from,
    storage: { from: mocks.bucket },
  },
}));
vi.mock("@/integrations/supabase/client", supabaseMock);
vi.mock("@/lib/supabase", supabaseMock);
vi.mock("sonner", async (importOriginal) => ({
  ...(await importOriginal<typeof import("sonner")>()),
  toast: mocks.toast,
}));

// These need browser features that jsdom does not have.
vi.mock("react-pdf", () => ({
  Document: ({ file }: { file: string }) => <p>PDF: {file}</p>,
  Page: () => null,
  pdfjs: { version: "test", GlobalWorkerOptions: {} },
}));
vi.mock("@/components/enrollment/SimulatorRoom", () => ({ SimulatorRoom: () => null }));
vi.mock("@vercel/analytics/react", () => ({ Analytics: () => null }));

const row = (material_id: string, subject: string | null, title: string) => ({
  material_id,
  subject,
  title,
  url: `materials/${title}`,
});

const ROWS = [
  row("AE1E", "Aerospace Engineering", "Exercises_AE1.pdf"),
  row("AE1L", "Aerospace Engineering", "Lecture_AE1.pdf"),
  row("AE4L", "Aerospace Engineering", "Lecture_AE4.pdf"),
  row("M1E", "Maths", "Exercises_M1.pdf"),
  row("M1L", "Maths", "Lecture_M1.pdf"),
  row("M1T", "Maths", "Level_Test_M1.pdf"),
  row("M9Z", "Maths", "Formula_Sheet.pdf"),
  row("misc", null, "Study_Planner.pdf"),
];

const answerWith = (materials: { data: unknown; error: { message: string } | null }, profile: object | null = null) =>
  mocks.from.mockImplementation((table: string) => {
    if (table === "materials") return fakeQuery(materials);
    return fakeQuery({ data: table === "student_files" ? [] : profile, error: null });
  });

const renderVault = (view?: MaterialsView, unlocked_materials?: unknown) =>
  renderWithQueries(<MaterialsVault view={view} profile={unlocked_materials ? { unlocked_materials } : null} />);

const findDropdown = (name: RegExp) => screen.findByRole("button", { name });
const open = async (...names: RegExp[]) => {
  for (const name of names) fireEvent.click(await findDropdown(name));
};
const fileLabels = (className: RegExp) =>
  within(screen.getByRole("region", { name: className }))
    .getAllByRole("listitem")
    .map((item) => item.textContent);

beforeEach(() => {
  vi.resetAllMocks();
  localStorage.clear();
  vi.stubGlobal("scrollTo", vi.fn());
  mocks.getSession.mockResolvedValue({ data: { session: null } });
  mocks.onAuthStateChange.mockReturnValue({ data: { subscription: { unsubscribe: () => {} } } });
  mocks.bucket.mockReturnValue({ createSignedUrl: mocks.createSignedUrl });
  mocks.createSignedUrl.mockResolvedValue({ data: { signedUrl: "https://signed.test/file.pdf?token=1" }, error: null });
  answerWith({ data: ROWS, error: null });
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  window.history.replaceState({}, "", "/");
});

describe("the files on each page", () => {
  it.each<[MaterialsView | undefined, string, string[], string[]]>([
    [
      "syllabus",
      "Syllabus Summaries, Class Notes & Homework",
      ["Maths 2 files", "Physics 0 files", "Aerospace Engineering 2 files", "Other 1 file"],
      ["Class notes Coming soon", "Lecture slides Locked", "Homework Coming soonHand in Locked"],
    ],
    [
      "exercises",
      "Exam Exercises",
      ["Maths 2 files", "Physics 0 files", "Aerospace Engineering 1 file"],
      ["Exercises LockedHand in Locked", "Level test Locked"],
    ],
    [
      undefined,
      "Syllabus Summaries & Exam Exercises",
      ["Maths 4 files", "Physics 0 files", "Aerospace Engineering 3 files", "Other 1 file"],
      ["Lecture Locked", "Exercises Locked", "Level test Locked"],
    ],
  ])("are right for the %s view", async (view, heading, bars, m1Files) => {
    renderVault(view);
    await findDropdown(/^maths/i);

    expect(screen.getByRole("heading", { level: 2, name: heading })).toBeTruthy();
    expect(screen.getAllByRole("button").map((bar) => bar.textContent)).toEqual(bars);

    await open(/^maths/i, /^M1 /);
    expect(fileLabels(/^M1 /)).toEqual(m1Files);
    // These visitors are signed out, so they have no files of their own.
    expect(mocks.from).not.toHaveBeenCalledWith("student_files");
  });

  it("lists a class without files as coming soon on the dashboard, with nothing to open", async () => {
    renderVault();
    await open(/^aerospace/i);

    const row = screen.getByRole("heading", { level: 4, name: "AE5 Structures and Materials" }).parentElement!;
    expect(within(row).getByText("Coming soon")).toBeTruthy();
    expect(screen.queryByRole("button", { name: /^AE5/ })).toBeNull();
    expect(screen.getAllByText("Coming soon")).toHaveLength(5);
  });

  it("shows unrecognised files under Other, with a readable title", async () => {
    renderVault("syllabus");

    await open(/^other/i);
    expect(screen.getByText("Study Planner")).toBeTruthy();

    await open(/^maths/i);
    const maths = within(screen.getByRole("region", { name: /^maths/i }));
    fireEvent.click(maths.getByRole("button", { name: /^other/i }));
    expect(maths.getByText("Formula Sheet")).toBeTruthy();
  });
});

describe("the dropdowns", () => {
  it("start closed, and several can be open at once", async () => {
    renderVault();
    const maths = await findDropdown(/^maths/i);
    const physics = await findDropdown(/^physics/i);
    expect(maths.getAttribute("aria-expanded")).toBe("false");
    expect(screen.queryByText("Functions and Graphs", { exact: false })).toBeNull();

    fireEvent.click(maths);
    fireEvent.click(physics);
    expect(maths.getAttribute("aria-expanded")).toBe("true");
    expect(physics.getAttribute("aria-expanded")).toBe("true");

    fireEvent.click(maths);
    expect(maths.getAttribute("aria-expanded")).toBe("false");
    expect(physics.getAttribute("aria-expanded")).toBe("true");
  });

  // A browser clicks a focused button on Enter unless a key handler prevents it; jsdom leaves that step out.
  const pressEnter = (element: HTMLElement) => {
    element.focus();
    expect(document.activeElement).toBe(element);
    if (fireEvent.keyDown(element, { key: "Enter" })) fireEvent.click(element);
  };

  it("work with the keyboard", async () => {
    renderVault();
    const maths = await findDropdown(/^maths/i);
    expect(maths.tagName).toBe("BUTTON");

    maths.focus();
    fireEvent.keyDown(maths, { key: "ArrowDown" });
    expect(document.activeElement).toBe(await findDropdown(/^physics/i));

    pressEnter(maths);
    pressEnter(await findDropdown(/^M1 /));
    expect(screen.getByText("Level test")).toBeTruthy();
  });
});

describe("opening files", () => {
  it("is not possible for locked files", async () => {
    renderVault("exercises", ["AE1E"]);
    await open(/^maths/i, /^M1 /);

    expect(screen.queryByRole("button", { name: /^exercises/i })).toBeNull();
    fireEvent.click(screen.getByText("Exercises", { selector: "li span" }));
    // The exercises, the box to hand them in and the level test
    expect(screen.getAllByText("Locked")).toHaveLength(3);
    expect(mocks.createSignedUrl).not.toHaveBeenCalled();
  });

  it.each([
    ["a list", ["M1E"]],
    ["text", '["AE1E", "M1E"]'],
  ])("asks for a signed address when the unlocked files are stored as %s", async (_format, unlocked) => {
    renderVault("exercises", unlocked);
    expect(screen.queryByText(/public preview/i)).toBeNull();
    await open(/^maths/i, /^M1 /, /^exercises/i);

    expect(await screen.findByText("PDF: https://signed.test/file.pdf?token=1")).toBeTruthy();
    expect(mocks.bucket).toHaveBeenCalledWith("materials");
    expect(mocks.createSignedUrl).toHaveBeenCalledTimes(1);
    expect(mocks.createSignedUrl).toHaveBeenCalledWith("Exercises_M1.pdf", 60);

    fireEvent.click(screen.getByRole("button", { name: "Close" }));
    expect(screen.queryByText(/^PDF:/)).toBeNull();
    expect(mocks.toast.custom).toHaveBeenCalledTimes(1);
  });

  it("says so when the file is refused", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    mocks.createSignedUrl.mockResolvedValue({ data: null, error: { message: "Object not found" } });
    renderVault("exercises", ["M1E"]);
    await open(/^maths/i, /^M1 /, /^exercises/i);

    await waitFor(() =>
      expect(mocks.toast.error).toHaveBeenCalledWith("This file could not be opened", {
        description: expect.stringContaining("You may not have access to it yet"),
      }),
    );
    expect(screen.queryByText(/^PDF:/)).toBeNull();
  });
});

it("reports a failed load instead of an empty list, and can try again", async () => {
  answerWith({ data: null, error: { message: "Denied" } });
  renderVault();

  expect((await screen.findByRole("alert")).textContent).toContain("The study materials could not be loaded.");
  expect(screen.queryByRole("button", { name: /^maths/i })).toBeNull();

  answerWith({ data: ROWS, error: null });
  fireEvent.click(screen.getByRole("button", { name: "Try again" }));

  expect(await findDropdown(/^maths/i)).toBeTruthy();
  expect(screen.queryByRole("alert")).toBeNull();
});

it("has a page for exam exercises and one for the syllabus, with links between them", async () => {
  mocks.getSession.mockResolvedValue({ data: { session: { user: { id: "user-1" } } } });
  answerWith({ data: ROWS, error: null }, { unlocked_materials: ["M1L"] });
  window.history.pushState({}, "", "/exam-exercises");
  render(<App />);

  expect(await screen.findByRole("heading", { level: 2, name: "Exam Exercises" })).toBeTruthy();
  expect(document.title).toBe("Exam Exercises | TU Delft Aerospace Preparation");
  const pages = within(screen.getByRole("navigation", { name: "Study materials" }));
  expect(pages.getByRole("link", { name: "Exam Exercises" }).getAttribute("aria-current")).toBe("page");
  await open(/^maths/i);

  fireEvent.click(pages.getByRole("link", { name: "Syllabus, Notes & Homework" }));

  expect(
    await screen.findByRole("heading", { level: 2, name: "Syllabus Summaries, Class Notes & Homework" }),
  ).toBeTruthy();
  expect(window.location.pathname).toBe("/syllabus");
  expect(document.title).toBe("Exam Syllabus | TU Delft Aerospace Preparation");
  expect((await findDropdown(/^maths/i)).getAttribute("aria-expanded")).toBe("false");

  await open(/^maths/i, /^M1 /);
  expect(await findDropdown(/^lecture/i)).toBeTruthy();
});
