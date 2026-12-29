import { useEffect, useId, useRef, type ReactNode } from "react";
import type { Student } from "@/components/classes/admin/useStudents";
import { QueryError } from "@/components/classes/QueryError";
import { PdfViewer } from "@/components/enrollment/PdfViewer";
import { Skeleton } from "@/components/ui/skeleton";
import { useOpenStudentFile } from "@/hooks/useOpenStudentFile";
import { useStudentFiles } from "@/hooks/useStudentFiles";
import { AccessSection } from "./AccessSection";
import { FilesByClass } from "./FilesByClass";
import { OtherFiles } from "./OtherFiles";
import { StudentHeader } from "./StudentHeader";
import { studentIdOf, useHandIns } from "./useHandIns";

function PanelSection({ title, children }: { title: string; children: ReactNode }) {
  const headingId = useId();
  return (
    <section aria-labelledby={headingId} className="space-y-4 border-t border-slate-200 pt-6">
      <h4 id={headingId} className="text-lg font-black text-slate-900">
        {title}
      </h4>
      {children}
    </section>
  );
}

interface StudentPanelProps {
  student: Student;
  /** Moves the keyboard focus here, when the button that opened this student is gone. */
  takesFocus: boolean;
}

/** Everything about one student. Give it the student's id as key, so that nothing of another student remains. */
export function StudentPanel({ student, takesFocus }: StudentPanelProps) {
  const headingId = useId();
  const headingRef = useRef<HTMLHeadingElement>(null);
  const files = useStudentFiles(student.id);
  const handIns = useHandIns();
  const { openFile, pdfUrl, closePdf } = useOpenStudentFile();

  useEffect(() => {
    if (takesFocus) headingRef.current?.focus();
  }, [takesFocus]);

  const skeleton = <Skeleton className="h-32 w-full rounded-2xl" role="status" aria-label="Loading the files" />;

  return (
    <section
      aria-labelledby={headingId}
      className="space-y-6 rounded-[2rem] border border-slate-100 bg-white p-4 shadow-sm md:p-8"
    >
      <StudentHeader student={student} headingId={headingId} headingRef={headingRef} />

      {files.isError && (
        <QueryError
          message={
            files.data
              ? "The latest personal files could not be loaded, so this page may be out of date."
              : "The personal files could not be loaded."
          }
          onRetry={() => void files.refetch()}
        />
      )}
      {handIns.isError && (
        <QueryError
          message={
            handIns.data
              ? "The latest homework and exercises could not be loaded, so this page may be out of date."
              : "The homework and exercises could not be loaded."
          }
          onRetry={() => void handIns.refetch()}
        />
      )}

      {/* Without the current files, an upload could not replace the earlier one. */}
      {!(files.isError && !files.data) && (
        <>
          <PanelSection title="1. Files by class">
            {files.data && !handIns.isPending ? (
              <FilesByClass
                student={student}
                files={files.data}
                handIns={handIns.data?.filter((handIn) => studentIdOf(handIn) === student.id) ?? null}
                onOpen={openFile}
              />
            ) : (
              skeleton
            )}
          </PanelSection>
          <PanelSection title="2. Other files">
            {files.data ? <OtherFiles student={student} files={files.data} onOpen={openFile} /> : skeleton}
          </PanelSection>
        </>
      )}
      <PanelSection title="3. Access">
        <AccessSection student={student} />
      </PanelSection>

      {pdfUrl && <PdfViewer url={pdfUrl} onClose={closePdf} asksFeedback={false} />}
    </section>
  );
}
