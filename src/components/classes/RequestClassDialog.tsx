import { useRef, useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { CANCELLATION_POLICY, classSpan, formatSpan, localTimeZone, type Duration } from "./classTimes";
import { DIALOG_CLASS } from "./dialogClass";
import { useRequestClass } from "./useClasses";

interface RequestClassDialogProps {
  open: boolean;
  /** The chosen time. Null only while the dialog is closed. */
  start: Date | null;
  minutes: Duration;
  /** The chosen time disappeared from the open times. */
  isGone: boolean;
  onClose: () => void;
  onSent: () => void;
  onCloseAutoFocus: (event: Event) => void;
}

/** Keep this mounted: the text stays when a student closes it to choose another time. */
export function RequestClassDialog({
  open,
  start,
  minutes,
  isGone,
  onClose,
  onSent,
  onCloseAutoFocus,
}: RequestClassDialogProps) {
  const requestClass = useRequestClass();
  const topicRef = useRef<HTMLInputElement>(null);
  const [topic, setTopic] = useState("");
  const [notes, setNotes] = useState("");
  const [submitted, setSubmitted] = useState(false);

  const topicMissing = submitted && !topic.trim();

  const close = () => {
    // The answer decides what happens next, so wait for it.
    if (requestClass.isPending) return;
    setSubmitted(false);
    requestClass.reset();
    onClose();
  };

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    setSubmitted(true);
    if (!topic.trim()) {
      topicRef.current?.focus();
      return;
    }
    if (!start || isGone || requestClass.isPending) return;
    requestClass.mutate(
      {
        _starts_at: start.toISOString(),
        _duration_minutes: minutes,
        _topic: topic.trim(),
        _notes: notes.trim() || undefined,
      },
      {
        onSuccess: () => {
          setTopic("");
          setNotes("");
          setSubmitted(false);
          onSent();
        },
      },
    );
  };

  return (
    <Dialog open={open} onOpenChange={(next) => !next && close()}>
      <DialogContent className={DIALOG_CLASS} onCloseAutoFocus={onCloseAutoFocus}>
        <DialogHeader className="pr-6 text-left">
          <DialogTitle className="text-xl font-black uppercase italic">Request a class</DialogTitle>
          <DialogDescription className="text-slate-700">
            Check the time and tell us what you want to work on.
          </DialogDescription>
        </DialogHeader>

        {start && (
          <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-1 rounded-2xl bg-slate-100 p-4 text-sm text-slate-900">
            <dt className="font-bold">When</dt>
            <dd>{formatSpan(classSpan(start, minutes))}</dd>
            <dt className="font-bold">Length</dt>
            <dd>{minutes} minutes</dd>
            <dt className="font-bold">Time zone</dt>
            <dd className="break-words">{localTimeZone()}</dd>
          </dl>
        )}

        <form onSubmit={handleSubmit} noValidate className="min-w-0 space-y-5">
          <div className="space-y-2">
            <Label htmlFor="class-topic">Topic</Label>
            <Input
              ref={topicRef}
              id="class-topic"
              value={topic}
              maxLength={120}
              onChange={(event) => setTopic(event.target.value)}
              placeholder="For example: calculus, exam exercises"
              aria-required="true"
              aria-invalid={topicMissing}
              aria-describedby={topicMissing ? "class-topic-error" : undefined}
            />
            {topicMissing && (
              <p id="class-topic-error" role="alert" className="text-sm font-medium text-red-700">
                Please add a topic.
              </p>
            )}
          </div>

          <div className="space-y-2">
            <Label htmlFor="class-notes">Notes (optional)</Label>
            <Textarea
              id="class-notes"
              value={notes}
              maxLength={1000}
              onChange={(event) => setNotes(event.target.value)}
            />
          </div>

          {requestClass.error && (
            <p role="alert" className="text-sm font-medium text-red-700">
              {requestClass.error.message}
            </p>
          )}

          {isGone && !requestClass.isPending ? (
            <div className="space-y-3">
              <p role="alert" className="text-sm font-medium text-red-700">
                This time is no longer open. Your text is kept while you choose another time.
              </p>
              <Button type="button" variant="navy" className="w-full" onClick={close}>
                Choose another time
              </Button>
            </div>
          ) : (
            <div className="space-y-3">
              <p id="class-cancellation-policy" className="text-sm font-bold text-slate-900">
                {CANCELLATION_POLICY}
              </p>
              <Button
                type="submit"
                variant="navy"
                className="w-full"
                disabled={requestClass.isPending}
                aria-describedby="class-cancellation-policy"
              >
                {requestClass.isPending ? "Sending..." : "Send request"}
              </Button>
            </div>
          )}
        </form>
      </DialogContent>
    </Dialog>
  );
}
