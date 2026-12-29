import { afterEach, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { LazyCalendarGrid } from "@/components/classes/LazyCalendarGrid";

// Never loads FullCalendar; behaves like a calendar that breaks.
vi.mock("@/components/classes/CalendarGrid", () => ({
  default: () => {
    throw new Error("Calendar is broken");
  },
}));

afterEach(() => {
  vi.restoreAllMocks();
});

it("keeps the rest of the page when the calendar breaks", async () => {
  vi.spyOn(console, "error").mockImplementation(() => {}); // React logs the caught error

  render(
    <>
      <p>Rest of the page</p>
      <LazyCalendarGrid items={[]} onRangeChange={() => {}} onItemClick={() => {}} />
    </>,
  );

  expect((await screen.findByRole("alert")).textContent).toMatch(/calendar could not be loaded/i);
  expect(screen.getByText("Rest of the page")).toBeTruthy();
});
