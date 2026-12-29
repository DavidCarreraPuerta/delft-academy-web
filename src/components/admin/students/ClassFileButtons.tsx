import { useRef, useState } from "react";
import type { Student } from "@/components/classes/admin/useStudents";
import { Button } from "@/components/ui/button";
import { findFileProblem } from "@/lib/homework";
import { PDF_ACCEPT, PDF_RULES, type StudentFile, type StudentFileKind } from "@/lib/studentFiles";
import { cn } from "@/lib/utils";
import { ConfirmDialog } from "./ConfirmDialog";
import { useChangeStudentFiles } from "./useChangeStudentFiles";

interface ClassFileButtonsProps {
  student: Student;
  classCode: string;
  kind: StudentFileKind;
  /** Names the file for screen readers and in questions, for example "AE1 class notes". */
  work: string;
  /** The file uploaded before, if any. */
  file?: StudentFile;
  /** Set for corrected work, whose buttons are next to those of the student's own file. */
  isCorrected?: boolean;
  onOpen: (file: StudentFile, name: string) => void;
}

/** Uploads, opens, replaces and deletes one PDF of a student and class. */
export function ClassFileButtons({
  student,
  classCode,
  kind,
  work,
  file,
  isCorrected = false,
  onOpen,
}: ClassFileButtonsProps) {
  const { upload, remove, isBusy } = useChangeStudentFiles(student.id, work);
  const uploadButton = useRef<HTMLButtonElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const [problem, setProblem] = useState<string | null>(null);
  /** What the admin still has to confirm. */
  const [question, setQuestion] = useState<{ replacement: File | null } | null>(null);

  const save = (newFile: File) =>
    upload.mutate({ file: newFile, kind, classCode, title: null, replaced: file });

  const handleFiles = async (files: File[]) => {
    setProblem(null);
    const found = await findFileProblem(files, PDF_RULES);
    if (found) setProblem(found);
    else if (file) setQuestion({ replacement: files[0] });
    else save(files[0]);
  };

  // Not "disabled", which would lose the keyboard focus while saving.
  const busyProps = { "aria-disabled": isBusy, className: cn(isBusy && "cursor-default opacity-50") };
  const textOf = (action: string) => (isCorrected ? `${action} corrected` : action);
  const uploadText = textOf(file ? "Replace" : "Upload");

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap gap-2">
        {file && (
          <Button
            size="sm"
            variant="navy"
            {...busyProps}
            aria-label={`${textOf("Open")}: ${work}`}
            onClick={() => !isBusy && onOpen(file, work)}
          >
            {textOf("Open")}
          </Button>
        )}
        <Button
          ref={uploadButton}
          size="sm"
          variant="outline"
          {...busyProps}
          aria-label={`${uploadText}: ${work}`}
          onClick={() => !isBusy && input.current?.click()}
        >
          {isBusy ? "Saving..." : uploadText}
        </Button>
        {file && (
          <Button
            size="sm"
            variant="outline"
            {...busyProps}
            aria-label={`${textOf("Delete")}: ${work}`}
            onClick={() => !isBusy && setQuestion({ replacement: null })}
          >
            {textOf("Delete")}
          </Button>
        )}
      </div>
      <input
        ref={input}
        type="file"
        accept={PDF_ACCEPT}
        aria-label={`Choose a PDF: ${work}`}
        className="hidden"
        onChange={(event) => {
          const files = Array.from(event.target.files ?? []);
          // Otherwise choosing the same file again would do nothing.
          event.target.value = "";
          if (files.length > 0) void handleFiles(files);
        }}
      />
      {problem && (
        <p role="alert" className="text-sm font-medium text-red-700">
          {problem}
        </p>
      )}
      <p role="status" className="sr-only">
        {isBusy ? `Saving: ${work}` : ""}
      </p>

      {question && file && (
        <ConfirmDialog
          title={question.replacement ? `Replace the ${work}?` : `Delete the ${work}?`}
          description={`${student.name} will no longer have the current file. You can't undo this.`}
          confirmLabel={question.replacement ? "Replace" : "Delete"}
          onConfirm={() => (question.replacement ? save(question.replacement) : remove.mutate(file))}
          onClose={() => setQuestion(null)}
          returnFocusTo={uploadButton}
        />
      )}
    </div>
  );
}
