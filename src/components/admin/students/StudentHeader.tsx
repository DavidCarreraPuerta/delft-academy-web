import { useRef, useState, type RefObject } from "react";
import type { Student } from "@/components/classes/admin/useStudents";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { NameDialog } from "./NameDialog";
import { programmeNameOf } from "./programmes";
import { StatusDialog } from "./StatusDialog";

interface StudentHeaderProps {
  student: Student;
  headingId: string;
  headingRef: RefObject<HTMLHeadingElement>;
}

/** Who the student is, with the name, status and programme to change. */
export function StudentHeader({ student, headingId, headingRef }: StudentHeaderProps) {
  const [openDialog, setOpenDialog] = useState<"name" | "status" | null>(null);
  const nameButton = useRef<HTMLButtonElement>(null);
  const statusButton = useRef<HTMLButtonElement>(null);
  const close = () => setOpenDialog(null);

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex min-w-0 flex-wrap items-center gap-3">
          <h3
            id={headingId}
            ref={headingRef}
            tabIndex={-1}
            className="min-w-0 text-xl font-black text-slate-900 outline-none [overflow-wrap:anywhere]"
          >
            {student.name}
          </h3>
          <Button ref={nameButton} size="sm" variant="outline" onClick={() => setOpenDialog("name")}>
            Edit name
          </Button>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <span
            className={cn(
              "rounded-full px-3 py-1 text-xs font-black uppercase",
              student.isActive ? "bg-green-100 text-green-900" : "bg-slate-200 text-slate-900",
            )}
          >
            {student.isActive ? "Active" : "Inactive"}
          </span>
          <Button
            ref={statusButton}
            size="sm"
            variant="outline"
            aria-label="Change status and programme"
            onClick={() => setOpenDialog("status")}
          >
            Change
          </Button>
        </div>
      </div>
      <p className="text-sm font-medium text-slate-700 [overflow-wrap:anywhere]">
        {[student.email, programmeNameOf(student.programme)].filter(Boolean).join(" · ")}
      </p>
      <p className="text-sm text-slate-700">
        Booking and the simulator only open for active students on the BSc Aerospace programme.
      </p>

      {openDialog === "name" && <NameDialog student={student} onClose={close} returnFocusTo={nameButton} />}
      {openDialog === "status" && <StatusDialog student={student} onClose={close} returnFocusTo={statusButton} />}
    </div>
  );
}
