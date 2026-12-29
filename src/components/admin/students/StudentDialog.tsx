import type { ReactNode, RefObject } from "react";
import { DIALOG_CLASS } from "@/components/classes/dialogClass";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { cn } from "@/lib/utils";

interface StudentDialogProps {
  title: string;
  description: ReactNode;
  /** While something is being saved, the answer decides what happens next. */
  isPending: boolean;
  onClose: () => void;
  /** Gets the keyboard focus when the dialog closes. */
  returnFocusTo: RefObject<HTMLElement>;
  children: ReactNode;
}

/** Dialog with a form about one student. Render this only while it is open, so that it starts fresh. */
export function StudentDialog({
  title,
  description,
  isPending,
  onClose,
  returnFocusTo,
  children,
}: StudentDialogProps) {
  return (
    <Dialog open onOpenChange={(open) => !open && !isPending && onClose()}>
      <DialogContent
        className={cn(DIALOG_CLASS, "[overflow-wrap:anywhere]")}
        onInteractOutside={(event) => event.preventDefault()}
        onCloseAutoFocus={(event) => {
          event.preventDefault();
          returnFocusTo.current?.focus();
        }}
      >
        <DialogHeader className="pr-6 text-left">
          <DialogTitle className="text-xl font-black">{title}</DialogTitle>
          <DialogDescription className="text-slate-700">{description}</DialogDescription>
        </DialogHeader>
        {children}
      </DialogContent>
    </Dialog>
  );
}

/** Repeats the error in the dialog: messages outside it are hidden from screen readers. */
export const DialogError = ({ message }: { message?: string }) =>
  message ? (
    <p role="alert" className="text-sm font-medium text-red-700">
      {message}
    </p>
  ) : null;
