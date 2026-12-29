import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { fireEvent, screen, waitFor } from "@testing-library/react";
import { RecentHandIns } from "@/components/admin/students/RecentHandIns";
import type { Student } from "@/components/classes/admin/useStudents";
import { downloadNameOf } from "@/lib/homework";
import { fakeQuery, renderWithQueries } from "./classTestUtils";

const mocks = vi.hoisted(() => ({
  rpc: vi.fn(),
  bucket: vi.fn(),
  createSignedUrl: vi.fn(),
  toastError: vi.fn(),
}));

vi.mock("@/integrations/supabase/client", () => ({
  supabase: { rpc: mocks.rpc, storage: { from: mocks.bucket } },
}));
vi.mock("sonner", () => ({ toast: { error: mocks.toastError } }));

/** Ana's chosen name differs from the one of her account. */
const ANA: Student = {
  id: "a",
  name: "Ana Smith",
  accountName: "ana",
  email: "ana@example.com",
  isActive: true,
  programme: null,
  unlocked: [],
};

const row = (id: string, first_name: string | null, email: string | null, class_code = "AE1") => ({
  file_path: `${id}/${class_code}.pdf`,
  class_code,
  first_name,
  last_name: null,
  email,
  handed_in_at: "2026-12-29T23:30:00Z",
});

const answerWith = (data: unknown[] | null, error: { message: string } | null = null) =>
  mocks.rpc.mockImplementation(() => fakeQuery({ data, error, count: data?.length }));

const onOpenStudent = vi.fn();
const renderList = () => renderWithQueries(<RecentHandIns students={[ANA]} onOpenStudent={onOpenStudent} />);

beforeEach(() => {
  vi.resetAllMocks();
  mocks.bucket.mockReturnValue({ createSignedUrl: mocks.createSignedUrl });
  mocks.createSignedUrl.mockResolvedValue({ data: { signedUrl: "https://signed.test/homework" }, error: null });
});

afterEach(() => {
  vi.restoreAllMocks();
});

it("shows the chosen name, class, kind and day in Delft, whatever is known about the student", async () => {
  answerWith([row("a", "ana", "ana@example.com"), row("b", null, "ben@example.com", "PH2E"), row("c", null, null)]);
  renderList();

  await screen.findByText("Ana Smith");
  const items = screen.getAllByRole("listitem").map((item) => item.textContent);
  expect(items).toEqual([
    "Ana SmithAE1 Homework · 30 Dec 2026Download",
    "ben@example.comPH2 Exercises · 30 Dec 2026Download",
    "Deleted accountAE1 Homework · 30 Dec 2026Download",
  ]);
});

it("opens a student by name, if the account still exists", async () => {
  answerWith([row("a", "ana", "ana@example.com"), row("c", null, null)]);
  renderList();

  fireEvent.click(await screen.findByRole("button", { name: "Ana Smith" }));

  expect(onOpenStudent).toHaveBeenCalledWith("a");
  expect(screen.queryByRole("button", { name: "Deleted account" })).toBeNull();
});

it("starts with the ten latest files", async () => {
  answerWith(Array.from({ length: 12 }, (_, index) => row(`student-${index}`, `Student ${index}`, null)));
  renderList();

  fireEvent.click(await screen.findByRole("button", { name: "Show all 12" }));

  expect(screen.getAllByRole("listitem")).toHaveLength(12);
  fireEvent.click(screen.getByRole("button", { name: "Show fewer" }));
  expect(screen.getAllByRole("listitem")).toHaveLength(10);
});

it.each([
  ["AE1", "AE1 Homework"],
  ["AE1E", "AE1 Exercises"],
])("downloads %s through a short-lived address with a readable file name", async (classCode, work) => {
  const opened: string[] = [];
  vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (this: HTMLAnchorElement) {
    opened.push(this.href);
  });
  answerWith([row("a", "ana", null, classCode)]);
  renderList();

  fireEvent.click(await screen.findByRole("button", { name: `Download: ${work}, Ana Smith` }));

  await waitFor(() => expect(opened).toEqual(["https://signed.test/homework"]));
  expect(mocks.bucket).toHaveBeenCalledWith("homework");
  expect(mocks.createSignedUrl).toHaveBeenCalledWith(`a/${classCode}.pdf`, 60, {
    download: `${work} - Ana Smith.pdf`,
  });
});

it("says so when a download fails", async () => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  mocks.createSignedUrl.mockResolvedValue({ data: null, error: { message: "Denied" } });
  answerWith([row("a", "ana", null)]);
  renderList();

  fireEvent.click(await screen.findByRole("button", { name: /^download/i }));

  await waitFor(() =>
    expect(mocks.toastError).toHaveBeenCalledWith("The file could not be downloaded", expect.anything()),
  );
});

it("tells an empty list apart from a failed load", async () => {
  answerWith(null, { message: "Denied" });
  renderList();

  expect((await screen.findByRole("alert")).textContent).toContain("The homework and exercises could not be loaded.");
  expect(screen.queryByText("Nothing has been handed in yet.")).toBeNull();

  answerWith([]);
  fireEvent.click(screen.getByRole("button", { name: "Try again" }));
  expect(await screen.findByText("Nothing has been handed in yet.")).toBeTruthy();
});

it.each([
  ["José O'Neil", "AE1 - José O'Neil.pdf"],
  ["../a&b?c#d%\"e", "AE1 - .. a b c d e.pdf"],
])("makes a safe file name for %s", (name, expected) => {
  expect(downloadNameOf("AE1", name)).toBe(expected);
});
