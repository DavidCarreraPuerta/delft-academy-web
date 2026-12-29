import { useState, type MouseEvent } from "react";
import { AlertTriangle } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { formatSpan } from "./classTimes";
import { DIALOG_CLASS } from "./dialogClass";
import { MeetingLink } from "./MeetingLink";
import {
  cancellationRule,
  ChargeNotAcceptedError,
  spanOf,
  STATUS_TEXT,
  useCancelClass,
  useNow,
  type CancellationRule,
  type ClassRow,
} from "./useClasses";

interface ClassDetailsDialogProps {
  classRow: ClassRow | null;
  onClose: () => void;
  /** For moving the focus back to what opened the dialog. */
  onCloseAutoFocus?: (event: Event) => void;
}

export function ClassDetailsDialog({ classRow, onClose, onCloseAutoFocus }: ClassDetailsDialogProps) {
  return (
    <Dialog open={classRow !== null} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className={DIALOG_CLASS} onCloseAutoFocus={onCloseAutoFocus}>
        {classRow && <ClassDetails key={classRow.id} classRow={classRow} onClose={onClose} />}
      </DialogContent>
    </Dialog>
  );
}

function ClassDetails({ classRow, onClose }: { classRow: ClassRow; onClose: () => void }) {
  const now = useNow();
  const cancelClass = useCancelClass();
  // The confirmation on screen. It changes only after a click, never under the pointer.
  const [step, setStep] = useState<CancellationRule | null>(null);
  const span = spanOf(classRow);
  const canCancel = step !== "closed" && cancellationRule(classRow, now) !== "closed";
  const isLive = classRow.status === "pending" || classRow.status === "confirmed";

  const handleCancel = (event: MouseEvent) => {
    // The second click of a double click must not accept a warning that has just appeared.
    if (event.detail > 1) return;
    // `now` can be 30 seconds old, and the limit may have passed since the confirmation opened.
    const rule = cancellationRule(classRow, new Date());
    if (rule === "closed" || (rule === "late" && step !== "late")) {
      setStep(rule);
      return;
    }
    cancelClass.mutate(
      { classId: classRow.id, acceptCharge: step === "late" },
      {
        onSuccess: onClose,
        onError: (error) => {
          if (error instanceof ChargeNotAcceptedError) setStep("late");
        },
      },
    );
  };

  return (
    <>
      <DialogHeader className="pr-6 text-left">
        <DialogTitle className="break-words text-xl font-black leading-tight">{classRow.topic}</DialogTitle>
        <DialogDescription className="text-slate-700">{formatSpan(span)}</DialogDescription>
      </DialogHeader>

      <p className="text-sm font-bold text-slate-900">{STATUS_TEXT[classRow.status]}</p>

      {classRow.notes && (
        <div className="text-sm text-slate-700">
          <h3 className="font-bold text-slate-900">Your notes</h3>
          <p className="whitespace-pre-wrap break-words">{classRow.notes}</p>
        </div>
      )}
      {classRow.reply && (
        <div className="text-sm text-slate-700">
          <h3 className="font-bold text-slate-900">Message from your tutor</h3>
          <p className="whitespace-pre-wrap break-words">{classRow.reply}</p>
        </div>
      )}
      {classRow.status === "confirmed" &&
        (classRow.meeting_link ? (
          <MeetingLink href={classRow.meeting_link} />
        ) : (
          <p className="text-sm text-slate-700">The meeting link has not been added yet.</p>
        ))}

      {canCancel && step === null && (
        <Button variant="outline" onClick={() => setStep(cancellationRule(classRow, new Date()))}>
          Cancel this class
        </Button>
      )}
      {canCancel && step === "free" && (
        <div className="space-y-3 rounded-2xl bg-slate-100 p-4">
          <p className="text-sm font-bold text-slate-900">Cancel this class? You can't undo this.</p>
          <div className="flex flex-wrap gap-2">
            <Button variant="navy" autoFocus onClick={() => setStep(null)}>
              Keep it
            </Button>
            <Button variant="destructive" disabled={cancelClass.isPending} onClick={handleCancel}>
              {cancelClass.isPending ? "Cancelling..." : "Yes, cancel"}
            </Button>
          </div>
        </div>
      )}
      {canCancel && step === "late" && (
        <div className="space-y-3 rounded-2xl border-2 border-red-700 bg-red-50 p-4">
          <div role="alert" className="flex gap-3 text-red-900">
            <AlertTriangle className="h-6 w-6 shrink-0" aria-hidden="true" />
            <div className="min-w-0 space-y-1">
              <p className="text-base font-black">This class will be charged in full</p>
              <p className="text-sm font-medium">
                It starts in less than 24 hours, so cancelling is no longer free. You can't undo this. If you are ill
                or have an emergency, contact us.
              </p>
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button variant="navy" autoFocus onClick={() => setStep(null)}>
              Keep class
            </Button>
            <Button variant="destructive" disabled={cancelClass.isPending} onClick={handleCancel}>
              {cancelClass.isPending ? "Cancelling..." : "Cancel and accept the charge"}
            </Button>
          </div>
        </div>
      )}
      {isLive && !canCancel && (
        <p role="status" className="text-sm text-slate-700">
          The start time has passed, so this class can no longer be cancelled here.
        </p>
      )}
    </>
  );
}
