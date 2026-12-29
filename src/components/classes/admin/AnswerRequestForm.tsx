import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useNow } from "../useClasses";
import { isValidMeetingLink, MeetingLinkField } from "./MeetingLinkField";
import { useUpdateClass, type ManagedClass } from "./useManageClasses";

/** Accept or decline one pending request. */
export function AnswerRequestForm({ request, onDone }: { request: ManagedClass; onDone?: () => void }) {
  const [link, setLink] = useState("");
  const [message, setMessage] = useState("");
  const [showError, setShowError] = useState(false);
  const accept = useUpdateClass("Class confirmed");
  const decline = useUpdateClass("Request declined");
  const started = new Date(request.starts_at) <= useNow();
  const isSaving = accept.isPending || decline.isPending;
  const reply = message.trim() || null;

  const handleAccept = () => {
    setShowError(true);
    if (!isValidMeetingLink(link)) return;
    accept.mutate(
      {
        id: request.id,
        expectedStatus: "pending",
        changes: { status: "confirmed", meeting_link: link.trim() || null, reply },
      },
      { onSuccess: onDone },
    );
  };

  const handleDecline = () =>
    decline.mutate(
      { id: request.id, expectedStatus: "pending", changes: { status: "declined", reply } },
      { onSuccess: onDone },
    );

  return (
    <div className="space-y-4">
      {started ? (
        <p className="text-sm font-medium text-slate-700">
          The requested time has passed, so you can only decline this request.
        </p>
      ) : (
        <MeetingLinkField
          id={`link-${request.id}`}
          label="Meeting link (recommended, you can add it later)"
          value={link}
          onChange={setLink}
          showError={showError}
        />
      )}
      <div className="space-y-2">
        <Label htmlFor={`message-${request.id}`}>Message to the student (optional)</Label>
        <Textarea
          id={`message-${request.id}`}
          value={message}
          maxLength={1000}
          onChange={(event) => setMessage(event.target.value)}
        />
      </div>
      <div className="flex flex-wrap gap-2">
        {!started && (
          <Button variant="navy" disabled={isSaving} onClick={handleAccept}>
            {accept.isPending ? "Saving..." : "Accept"}
          </Button>
        )}
        <Button variant="outline" disabled={isSaving} onClick={handleDecline}>
          {decline.isPending ? "Saving..." : "Decline"}
        </Button>
      </div>
    </div>
  );
}
