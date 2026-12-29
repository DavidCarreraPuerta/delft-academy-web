import { useState, type FormEvent, type RefObject } from "react";
import { Field } from "@/components/classes/admin/invoices/Field";
import type { Student } from "@/components/classes/admin/useStudents";
import { Button } from "@/components/ui/button";
import { DialogError, StudentDialog } from "./StudentDialog";
import { useChangeName } from "./useChangeStudent";

interface NameDialogProps {
  student: Student;
  onClose: () => void;
  returnFocusTo: RefObject<HTMLElement>;
}

export function NameDialog({ student, onClose, returnFocusTo }: NameDialogProps) {
  const changeName = useChangeName();
  const [name, setName] = useState(student.name);
  const [error, setError] = useState<string>();

  const save = (newName: string | null) => {
    if (!changeName.isPending) changeName.mutate({ studentId: student.id, name: newName }, { onSuccess: onClose });
  };

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    const trimmed = name.trim();
    if (trimmed) save(trimmed);
    else setError("Please enter a name.");
  };

  return (
    <StudentDialog
      title="Edit name"
      description={`Only you see this name, in the whole admin area. The account name, ${student.accountName}, doesn't change, and invoices still suggest it.`}
      isPending={changeName.isPending}
      onClose={onClose}
      returnFocusTo={returnFocusTo}
    >
      <form noValidate onSubmit={handleSubmit} className="min-w-0 space-y-4">
        <Field
          label="Name you see"
          value={name}
          maxLength={100}
          autoComplete="off"
          error={error}
          onChange={(event) => {
            setName(event.target.value);
            setError(undefined);
          }}
        />
        <DialogError message={changeName.error?.message} />
        <div className="flex flex-wrap gap-2">
          <Button type="submit" variant="navy" disabled={changeName.isPending}>
            {changeName.isPending ? "Saving..." : "Save name"}
          </Button>
          {student.name !== student.accountName && (
            <Button type="button" variant="outline" disabled={changeName.isPending} onClick={() => save(null)}>
              Use original name
            </Button>
          )}
        </div>
      </form>
    </StudentDialog>
  );
}
