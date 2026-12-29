import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, screen, waitFor } from "@testing-library/react";
import { RequestClassDialog } from "@/components/classes/RequestClassDialog";
import { localTimeZone } from "@/components/classes/classTimes";
import { renderWithQueries } from "./classTestUtils";

const mocks = vi.hoisted(() => ({
  requestClass: vi.fn(),
  toast: vi.fn(),
  onClose: vi.fn(),
  onSent: vi.fn(),
}));

vi.mock("@/integrations/supabase/client", () => ({ supabase: { rpc: mocks.requestClass } }));
vi.mock("@/hooks/use-toast", () => ({ toast: mocks.toast }));

// Local parts, so the form shows the same time in every time zone.
const START = new Date(2027, 0, 11, 16, 30);

const renderDialog = ({ isGone = false } = {}) =>
  renderWithQueries(
    <RequestClassDialog
      open
      start={START}
      minutes={90}
      isGone={isGone}
      onClose={mocks.onClose}
      onSent={mocks.onSent}
      onCloseAutoFocus={() => {}}
    />,
  );

const topicInput = () => screen.getByLabelText<HTMLInputElement>("Topic");
const notesInput = () => screen.getByLabelText<HTMLTextAreaElement>("Notes (optional)");
const type = (input: HTMLElement, value: string) => fireEvent.change(input, { target: { value } });
const send = () => fireEvent.click(screen.getByRole("button", { name: "Send request" }));

describe("RequestClassDialog", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    mocks.requestClass.mockResolvedValue({ data: "class-1", error: null });
  });

  it("shows the date, time, length and time zone", () => {
    renderDialog();

    expect(screen.getByText("Monday 11 January, 16:30 - 18:00")).toBeTruthy();
    expect(screen.getByText("90 minutes")).toBeTruthy();
    expect(screen.getByText(localTimeZone())).toBeTruthy();
  });

  it("shows the cancellation policy with the send button", () => {
    renderDialog();

    const policy = screen.getByText(
      "Free cancellation up to 24 hours before the class. After that, the class is charged in full. If you are ill or have an emergency, contact us.",
    );
    const button = screen.getByRole("button", { name: "Send request" });
    expect(button.getAttribute("aria-describedby")).toBe(policy.id);
  });

  it("asks for a topic before sending anything", () => {
    renderDialog();

    type(topicInput(), "   ");
    send();

    expect(screen.getByText("Please add a topic.")).toBeTruthy();
    expect(document.activeElement).toBe(topicInput());
    expect(mocks.requestClass).not.toHaveBeenCalled();
    expect(mocks.onSent).not.toHaveBeenCalled();
  });

  it("limits the topic and the notes like the database does", () => {
    renderDialog();

    expect(topicInput().maxLength).toBe(120);
    expect(notesInput().maxLength).toBe(1000);
  });

  it("sends exactly the arguments of the database function", async () => {
    renderDialog();
    type(topicInput(), "  Calculus ");
    type(notesInput(), " Chapter 3 ");

    send();

    await waitFor(() => expect(mocks.onSent).toHaveBeenCalledTimes(1));
    expect(mocks.requestClass.mock.calls).toEqual([
      [
        "request_class",
        {
          _starts_at: START.toISOString(),
          _duration_minutes: 90,
          _topic: "Calculus",
          _notes: "Chapter 3",
        },
      ],
    ]);
    expect(mocks.toast).toHaveBeenCalledWith({ title: "Request sent" });
  });

  it("shows the database error and keeps the form and its text when a request fails", async () => {
    const message = "You already have 5 requests waiting for an answer.";
    mocks.requestClass.mockResolvedValue({ data: null, error: { message } });
    renderDialog();
    type(topicInput(), "Calculus");
    type(notesInput(), "Chapter 3");

    send();

    expect((await screen.findByRole("alert")).textContent).toBe(message);
    expect(mocks.toast).toHaveBeenCalledTimes(1); // so no success message either
    expect(mocks.toast).toHaveBeenCalledWith(
      expect.objectContaining({ variant: "destructive", description: message }),
    );
    expect(mocks.onSent).not.toHaveBeenCalled();
    expect(mocks.onClose).not.toHaveBeenCalled();
    expect(topicInput().value).toBe("Calculus");
    expect(notesInput().value).toBe("Chapter 3");
  });

  it("does not send a time that is no longer open", () => {
    renderDialog({ isGone: true });
    type(topicInput(), "Calculus");

    expect(screen.getByRole("alert").textContent).toMatch(/no longer open/i);
    expect(screen.queryByRole("button", { name: "Send request" })).toBeNull();
    fireEvent.submit(topicInput().closest("form")!); // Enter in the topic field
    expect(mocks.requestClass).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole("button", { name: "Choose another time" }));
    expect(mocks.onClose).toHaveBeenCalledTimes(1);
  });
});
