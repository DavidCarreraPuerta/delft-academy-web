import { useRef, useState, type FormEvent, type RefObject } from "react";
import { Field } from "@/components/classes/admin/invoices/Field";
import type { Student } from "@/components/classes/admin/useStudents";
import { Button } from "@/components/ui/button";
import { opensOnSite } from "@/hooks/useOpenStudentFile";
import { findFileProblem, formatShortDate } from "@/lib/homework";
import { ANY_FILE_ACCEPT, ANY_FILE_RULES, type StudentFile } from "@/lib/studentFiles";
import { ConfirmDialog } from "./ConfirmDialog";
import { DialogError, StudentDialog } from "./StudentDialog";
import { useChangeStudentFiles } from "./useChangeStudentFiles";

interface UploadDialogProps {
  student: Student;
  onClose: () => void;
  returnFocusTo: RefObject<HTMLElement>;
}

function UploadDialog({ student, onClose, returnFocusTo }: UploadDialogProps) {
  const { upload } = useChangeStudentFiles(student.id, "other file");
  const [title, setTitle] = useState("");
  const [files, setFiles] = useState<File[]>([]);
  const [errors, setErrors] = useState<{ title?: string; file?: string }>({});
  const isChecking = useRef(false);

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    // Submitting twice would upload the file twice.
    if (upload.isPending || isChecking.current) return;
    isChecking.current = true;
    const fileProblem = await findFileProblem(files, ANY_FILE_RULES);
    isChecking.current = false;

    const found = {
      title: title.trim() ? undefined : "Please enter a title.",
      file: fileProblem ?? undefined,
    };
    setErrors(found);
    if (found.title || found.file) return;
    upload.mutate(
      { file: files[0], kind: "other", classCode: null, title: title.trim() },
      { onSuccess: onClose },
    );
  };

  return (
    <StudentDialog
      title="Upload file"
      description={`${student.name} will see this file on the Syllabus page, under "Your files".`}
      isPending={upload.isPending}
      onClose={onClose}
      returnFocusTo={returnFocusTo}
    >
      <form noValidate onSubmit={handleSubmit} className="min-w-0 space-y-4">
        <Field
          label="Title"
          value={title}
          maxLength={120}
          autoComplete="off"
          placeholder="For example: study plan"
          error={errors.title}
          onChange={(event) => setTitle(event.target.value)}
        />
        <Field
          label="File"
          type="file"
          accept={ANY_FILE_ACCEPT}
          className="h-auto"
          error={errors.file}
          onChange={(event) => setFiles(Array.from(event.target.files ?? []))}
        />
        <p className="text-sm text-slate-700">PDF, image (JPG or PNG), Word, PowerPoint or Excel, up to 25 MB.</p>
        <DialogError
          message={upload.isError ? "The file could not be uploaded. Check your connection and try again." : undefined}
        />
        <Button type="submit" variant="navy" disabled={upload.isPending}>
          {upload.isPending ? "Uploading..." : "Upload"}
        </Button>
      </form>
    </StudentDialog>
  );
}

interface OtherFileProps {
  student: Student;
  file: StudentFile;
  onOpen: (file: StudentFile, name: string) => void;
  /** Stays on the page when this file is deleted. */
  returnFocusTo: RefObject<HTMLElement>;
}

function OtherFile({ student, file, onOpen, returnFocusTo }: OtherFileProps) {
  const { remove, isBusy } = useChangeStudentFiles(student.id, file.id);
  const [isConfirming, setIsConfirming] = useState(false);
  const openText = opensOnSite(file) ? "Open" : "Download";

  return (
    <li className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 p-4 text-sm text-slate-700">
      <div className="min-w-0 flex-1 basis-40 [overflow-wrap:anywhere]">
        <h5 className="text-base font-black text-slate-900">{file.title}</h5>
        <p>{`uploaded ${formatShortDate(file.uploaded_at)}`}</p>
      </div>
      <div className="flex flex-wrap gap-2">
        <Button
          size="sm"
          variant="navy"
          disabled={isBusy}
          aria-label={`${openText}: ${file.title}`}
          onClick={() => onOpen(file, `${file.title} - ${student.name}`)}
        >
          {openText}
        </Button>
        <Button
          size="sm"
          variant="outline"
          disabled={isBusy}
          aria-label={`Delete: ${file.title}`}
          onClick={() => setIsConfirming(true)}
        >
          {isBusy ? "Deleting..." : "Delete"}
        </Button>
      </div>
      {isConfirming && (
        <ConfirmDialog
          title={`Delete ${file.title}?`}
          description={`${student.name} will no longer have this file. You can't undo this.`}
          confirmLabel="Delete"
          onConfirm={() => remove.mutate(file)}
          onClose={() => setIsConfirming(false)}
          returnFocusTo={returnFocusTo}
        />
      )}
    </li>
  );
}

interface OtherFilesProps {
  student: Student;
  files: StudentFile[];
  onOpen: (file: StudentFile, name: string) => void;
}

/** Files that don't belong to a class, each with its own title. */
export function OtherFiles({ student, files, onOpen }: OtherFilesProps) {
  const [isUploading, setIsUploading] = useState(false);
  const uploadButton = useRef<HTMLButtonElement>(null);
  const others = files.filter(({ kind }) => kind === "other");

  return (
    <div className="space-y-4">
      <Button ref={uploadButton} size="sm" variant="outline" onClick={() => setIsUploading(true)}>
        Upload file
      </Button>
      {others.length === 0 ? (
        <p className="text-sm text-slate-700">No other files yet.</p>
      ) : (
        <ul className="space-y-3">
          {others.map((file) => (
            <OtherFile key={file.id} student={student} file={file} onOpen={onOpen} returnFocusTo={uploadButton} />
          ))}
        </ul>
      )}
      {isUploading && (
        <UploadDialog student={student} onClose={() => setIsUploading(false)} returnFocusTo={uploadButton} />
      )}
    </div>
  );
}
