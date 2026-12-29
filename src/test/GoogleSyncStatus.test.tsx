import { beforeEach, expect, it, vi } from "vitest";
import { screen } from "@testing-library/react";
import { subMinutes } from "date-fns";
import { GoogleSyncStatus } from "@/components/classes/admin/GoogleSyncStatus";
import { formatDay, formatTime } from "@/components/classes/classTimes";
import { fakeQuery, renderWithQueries } from "./classTestUtils";

const mocks = vi.hoisted(() => ({ from: vi.fn(), toast: vi.fn() }));

vi.mock("@/integrations/supabase/client", () => ({ supabase: { from: mocks.from } }));
vi.mock("@/hooks/use-toast", () => ({ toast: mocks.toast }));

const minutesAgo = (minutes: number) => subMinutes(new Date(), minutes);
const shown = (date: Date) => `${formatDay(date)}, ${formatTime(date)}`;

const renderStatus = (lastRun: Date | null, lastSuccess: Date | null, lastError: string | null) => {
  const data = {
    last_run_at: lastRun?.toISOString() ?? null,
    last_success_at: lastSuccess?.toISOString() ?? null,
    last_error: lastError,
  };
  mocks.from.mockReturnValue(fakeQuery({ data, error: null }));
  renderWithQueries(<GoogleSyncStatus />);
};

beforeEach(() => {
  vi.resetAllMocks();
});

it("says when the sync has never run", async () => {
  renderStatus(null, null, null);

  expect(await screen.findByText("Google Calendar: not connected yet")).toBeTruthy();
});

it("shows the time of the last sync when all is well", async () => {
  const lastSync = minutesAgo(1);
  renderStatus(lastSync, lastSync, null);

  expect(await screen.findByText(`Google Calendar: up to date (last sync: ${shown(lastSync)})`)).toBeTruthy();
  expect(screen.queryByRole("alert")).toBeNull();
});

it("warns with the error and when the sync last worked", async () => {
  const lastSuccess = minutesAgo(30);
  renderStatus(minutesAgo(1), lastSuccess, "Google said no");

  expect((await screen.findByRole("alert")).textContent).toBe(
    `Warning: Google Calendar may be out of date. It last worked on ${shown(lastSuccess)}.`,
  );
  expect(screen.getByText("Google said no").closest("details")).toBeTruthy();
});

it("warns when the first sync failed", async () => {
  renderStatus(minutesAgo(1), null, "Google said no");

  expect((await screen.findByRole("alert")).textContent).toMatch(/It has not worked yet\.$/);
});

it("warns when the sync stopped running, even without an error", async () => {
  renderStatus(minutesAgo(11), minutesAgo(11), null);

  expect((await screen.findByRole("alert")).textContent).toMatch(/may be out of date/);
  expect(screen.queryByText("Error details")).toBeNull();
});

it("stays quiet when the status can't be read", async () => {
  mocks.from.mockReturnValue(fakeQuery({ data: null, error: { message: "table not found" } }));
  renderWithQueries(<GoogleSyncStatus />);

  expect(await screen.findByText("Google Calendar: not connected yet")).toBeTruthy();
  expect(mocks.from).toHaveBeenCalledTimes(1); // no immediate retry
  expect(mocks.toast).not.toHaveBeenCalled();
});
