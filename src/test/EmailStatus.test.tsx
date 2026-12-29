import { beforeEach, expect, it, vi } from "vitest";
import { screen } from "@testing-library/react";
import { subMinutes } from "date-fns";
import { EmailStatus } from "@/components/classes/admin/EmailStatus";
import { GoogleSyncStatus } from "@/components/classes/admin/GoogleSyncStatus";
import { formatDay, formatTime } from "@/components/classes/classTimes";
import { fakeQuery, renderWithQueries } from "./classTestUtils";

const mocks = vi.hoisted(() => ({ from: vi.fn(), toast: vi.fn() }));

vi.mock("@/integrations/supabase/client", () => ({ supabase: { from: mocks.from } }));
vi.mock("@/hooks/use-toast", () => ({ toast: mocks.toast }));

const minutesAgo = (minutes: number) => subMinutes(new Date(), minutes);
const shown = (date: Date) => `${formatDay(date)}, ${formatTime(date)}`;

const statusQuery = (lastRun: Date | null, lastSuccess: Date | null, lastError: string | null) =>
  fakeQuery({
    data: {
      last_run_at: lastRun?.toISOString() ?? null,
      last_success_at: lastSuccess?.toISOString() ?? null,
      last_error: lastError,
    },
    error: null,
  });

beforeEach(() => {
  vi.resetAllMocks();
});

it("says when the emails have never run", async () => {
  mocks.from.mockReturnValue(statusQuery(null, null, null));
  renderWithQueries(<EmailStatus />);

  expect(await screen.findByText("Emails: not set up yet")).toBeTruthy();
});

it("stays quiet when the table does not exist yet", async () => {
  mocks.from.mockReturnValue(fakeQuery({ data: null, error: { message: "table not found" } }));
  renderWithQueries(<EmailStatus />);

  expect(await screen.findByText("Emails: not set up yet")).toBeTruthy();
  expect(mocks.toast).not.toHaveBeenCalled();
});

it("warns with the error and when the emails last worked", async () => {
  const lastSuccess = minutesAgo(30);
  mocks.from.mockReturnValue(statusQuery(minutesAgo(1), lastSuccess, "Resend said no"));
  renderWithQueries(<EmailStatus />);

  expect((await screen.findByRole("alert")).textContent).toBe(
    `Warning: some emails about classes may not have been sent. Emails last worked on ${shown(lastSuccess)}.`,
  );
  expect(screen.getByText("Resend said no").closest("details")).toBeTruthy();
});

it("keeps the emails and the Google sync apart", async () => {
  const lastRun = minutesAgo(1);
  const queries: Record<string, ReturnType<typeof fakeQuery>> = {
    class_email_status: statusQuery(lastRun, lastRun, null),
    google_sync_status: statusQuery(lastRun, null, "Google said no"),
  };
  mocks.from.mockImplementation((table: string) => queries[table]);
  renderWithQueries(
    <>
      <GoogleSyncStatus />
      <EmailStatus />
    </>,
  );

  expect(await screen.findByText(`Emails: working (last run: ${shown(lastRun)})`)).toBeTruthy();
  expect((await screen.findByRole("alert")).textContent).toMatch(/^Warning: Google Calendar may be out of date\./);
});
