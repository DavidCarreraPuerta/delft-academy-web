import { useId, useRef, useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useSetCharge } from "./useBilling";

interface ChargeControlProps {
  classRow: { id: string; topic: string; charge_waived: boolean; waive_reason: string | null };
}

/** Marks a class as not charged for a justified reason, or undoes that. */
export function ChargeControl({ classRow }: ChargeControlProps) {
  const setCharge = useSetCharge();
  const id = useId();
  const containerRef = useRef<HTMLDivElement>(null);
  const reasonRef = useRef<HTMLTextAreaElement>(null);
  const [editing, setEditing] = useState(false);
  const [reason, setReason] = useState("");
  const [submitted, setSubmitted] = useState(false);

  const reasonMissing = submitted && !reason.trim();

  const close = () => {
    setEditing(false);
    setReason("");
    setSubmitted(false);
    // The button that had the focus is about to disappear.
    containerRef.current?.focus();
  };

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    setSubmitted(true);
    if (!reason.trim()) {
      reasonRef.current?.focus();
      return;
    }
    if (setCharge.isPending) return;
    setCharge.mutate({ id: classRow.id, reason: reason.trim() }, { onSuccess: close });
  };

  const renderContent = () => {
    if (classRow.charge_waived) {
      return (
        <div className="space-y-2">
          <p className="whitespace-pre-wrap break-words">Reason: {classRow.waive_reason || "none given"}</p>
          <Button
            size="sm"
            variant="outline"
            aria-label={`Undo and charge this class: ${classRow.topic}`}
            disabled={setCharge.isPending}
            onClick={() => setCharge.mutate({ id: classRow.id, reason: null }, { onSuccess: close })}
          >
            {setCharge.isPending ? "Saving..." : "Undo and charge this class"}
          </Button>
        </div>
      );
    }
    if (!editing) {
      return (
        <Button
          size="sm"
          variant="outline"
          aria-label={`Mark a justified reason: ${classRow.topic}`}
          onClick={() => setEditing(true)}
        >
          Mark a justified reason
        </Button>
      );
    }
    return (
      <form onSubmit={handleSubmit} noValidate className="space-y-3 rounded-2xl bg-slate-100 p-4">
        <div className="space-y-2">
          <Label htmlFor={`${id}-reason`}>Justified reason</Label>
          <Textarea
            ref={reasonRef}
            id={`${id}-reason`}
            autoFocus
            value={reason}
            maxLength={500}
            onChange={(event) => setReason(event.target.value)}
            aria-required="true"
            aria-invalid={reasonMissing}
            aria-describedby={reasonMissing ? `${id}-error ${id}-help` : `${id}-help`}
          />
          {reasonMissing && (
            <p id={`${id}-error`} role="alert" className="font-medium text-red-700">
              Please add a reason.
            </p>
          )}
          <p id={`${id}-help`}>
            For example: illness, or the class did not take place. The student may be able to see this, so leave out
            sensitive medical details.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button type="submit" size="sm" variant="navy" disabled={setCharge.isPending}>
            {setCharge.isPending ? "Saving..." : "Do not charge this class"}
          </Button>
          <Button type="button" size="sm" variant="outline" disabled={setCharge.isPending} onClick={close}>
            Back
          </Button>
        </div>
      </form>
    );
  };

  return (
    <div ref={containerRef} tabIndex={-1} className="min-w-0 text-sm text-slate-700 focus:outline-none">
      {renderContent()}
    </div>
  );
}
