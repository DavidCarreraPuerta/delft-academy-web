import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useNow } from "../useClasses";
import { isValidMeetingLink, MeetingLinkField } from "./MeetingLinkField";
import { useUpdateClass, type ManagedClass } from "./useManageClasses";

/** Change the meeting link of a confirmed class, or cancel it. */
export function ConfirmedClassForm({ classRow, onDone }: { classRow: ManagedClass; onDone: () => void }) {
  const [link, setLink] = useState(classRow.meeting_link ?? "");
  const [showError, setShowError] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const [message, setMessage] = useState("");
  const saveLink = useUpdateClass("Meeting link saved");
  const cancelClass = useUpdateClass("Class cancelled");
  const ended = new Date(classRow.ends_at) <= useNow();

  if (ended) return <p className="text-sm font-medium text-slate-700">This class has ended.</p>;

  const handleSaveLink = () => {
    setShowError(true);
    if (!isValidMeetingLink(link)) return;
    saveLink.mutate(
      { id: classRow.id, expectedStatus: "confirmed", changes: { meeting_link: link.trim() || null } },
      { onSuccess: onDone },
    );
  };

  const handleCancel = () =>
    cancelClass.mutate(
      {
        id: classRow.id,
        expectedStatus: "confirmed",
        changes: { status: "cancelled", cancelled_by: "admin", reply: message.trim() || null },
      },
      { onSuccess: onDone },
    );

  if (cancelling) {
    return (
      <div className="space-y-4 rounded-2xl bg-slate-100 p-4">
        <p className="text-sm font-bold text-slate-900">Cancel this class? You can't undo this.</p>
        <div className="space-y-2">
          <Label htmlFor="cancel-message">Message to the student (optional)</Label>
          <Textarea
            id="cancel-message"
            autoFocus
            value={message}
            maxLength={1000}
            onChange={(event) => setMessage(event.target.value)}
            aria-describedby="cancel-message-help"
          />
          <p id="cancel-message-help" className="text-sm text-slate-700">
            The student will see the cancellation and this message on their calendar page. If the class is soon,
            please also contact them directly.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="navy" onClick={() => setCancelling(false)}>
            Keep it
          </Button>
          <Button variant="destructive" disabled={cancelClass.isPending} onClick={handleCancel}>
            {cancelClass.isPending ? "Cancelling..." : "Yes, cancel"}
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <MeetingLinkField
        id="edit-link"
        label="Meeting link"
        value={link}
        onChange={setLink}
        showError={showError}
      />
      <div className="flex flex-wrap gap-2">
        <Button variant="navy" disabled={saveLink.isPending} onClick={handleSaveLink}>
          {saveLink.isPending ? "Saving..." : "Save link"}
        </Button>
        <Button variant="outline" onClick={() => setCancelling(true)}>
          Cancel this class
        </Button>
      </div>
    </div>
  );
}
