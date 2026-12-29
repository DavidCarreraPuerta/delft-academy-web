import { useId, useState, type FormEvent, type RefObject } from "react";
import type { Student } from "@/components/classes/admin/useStudents";
import { SELECT_CLASS } from "@/components/classes/selectClass";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { PROGRAMMES } from "./programmes";
import { DialogError, StudentDialog } from "./StudentDialog";
import { useChangeStatus } from "./useChangeStudent";

interface StatusDialogProps {
  student: Student;
  onClose: () => void;
  returnFocusTo: RefObject<HTMLElement>;
}

/** Changes the status and programme. Making a student inactive needs a confirmation. */
export function StatusDialog({ student, onClose, returnFocusTo }: StatusDialogProps) {
  const programmeId = useId();
  const changeStatus = useChangeStatus();
  const [isActive, setIsActive] = useState(student.isActive);
  const [programme, setProgramme] = useState(
    PROGRAMMES.some(({ code }) => code === student.programme) ? student.programme : "",
  );
  const [error, setError] = useState<string>();
  const [isConfirming, setIsConfirming] = useState(false);
  const [locksFiles, setLocksFiles] = useState(false);

  const save = () =>
    changeStatus.mutate(
      {
        _student_id: student.id,
        _active: isActive,
        // Null keeps the current programme.
        _programme: programme || null,
        _lock_materials: isConfirming && locksFiles,
      },
      { onSuccess: onClose },
    );

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    if (isActive && !programme) setError("Please choose a programme first.");
    else if (student.isActive && !isActive) setIsConfirming(true);
    else save();
  };

  if (isConfirming) {
    return (
      <StudentDialog
        title={`Make ${student.name} inactive?`}
        description="Booking and the simulator will close for this student. Classes that are already booked stay booked: you cancel those in Manage classes."
        isPending={changeStatus.isPending}
        onClose={onClose}
        returnFocusTo={returnFocusTo}
      >
        <label className="flex items-start gap-3 text-sm text-slate-900">
          <input
            type="checkbox"
            className="mt-0.5 h-4 w-4 shrink-0"
            checked={locksFiles}
            onChange={(event) => setLocksFiles(event.target.checked)}
          />
          <span>Also lock all files. Otherwise, the unlocked files stay open.</span>
        </label>
        <DialogError message={changeStatus.error?.message} />
        <div className="flex flex-wrap gap-2">
          <Button
            variant="outline"
            autoFocus
            disabled={changeStatus.isPending}
            onClick={() => {
              changeStatus.reset();
              setIsConfirming(false);
            }}
          >
            Back
          </Button>
          <Button variant="destructive" disabled={changeStatus.isPending} onClick={save}>
            {changeStatus.isPending ? "Saving..." : "Make inactive"}
          </Button>
        </div>
      </StudentDialog>
    );
  }

  return (
    <StudentDialog
      title="Change status"
      description={student.name}
      isPending={changeStatus.isPending}
      onClose={onClose}
      returnFocusTo={returnFocusTo}
    >
      <form noValidate onSubmit={handleSubmit} className="min-w-0 space-y-4">
        <fieldset className="space-y-2">
          <legend className="mb-2 text-sm font-bold text-slate-900">Status</legend>
          {[true, false].map((value) => (
            <label key={String(value)} className="flex items-center gap-3 text-sm text-slate-900">
              <input
                type="radio"
                name="status"
                className="h-4 w-4 shrink-0"
                checked={isActive === value}
                onChange={() => {
                  setIsActive(value);
                  setError(undefined);
                }}
              />
              {value ? "Active" : "Inactive"}
            </label>
          ))}
        </fieldset>
        <div className="space-y-2">
          <Label htmlFor={programmeId}>Programme</Label>
          <select
            id={programmeId}
            className={SELECT_CLASS}
            value={programme}
            aria-invalid={Boolean(error)}
            aria-describedby={error ? `${programmeId}-error` : undefined}
            onChange={(event) => {
              setProgramme(event.target.value);
              setError(undefined);
            }}
          >
            {!programme && <option value="">Choose a programme</option>}
            {PROGRAMMES.map(({ code, name }) => (
              <option key={code} value={code}>
                {name}
              </option>
            ))}
          </select>
          {error && (
            <p id={`${programmeId}-error`} role="alert" className="text-sm font-medium text-red-700">
              {error}
            </p>
          )}
        </div>
        <DialogError message={changeStatus.error?.message} />
        <Button type="submit" variant="navy" disabled={changeStatus.isPending}>
          {changeStatus.isPending ? "Saving..." : "Save"}
        </Button>
      </form>
    </StudentDialog>
  );
}
