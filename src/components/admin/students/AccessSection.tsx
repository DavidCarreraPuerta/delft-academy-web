import { useRef, useState } from "react";
import type { Student } from "@/components/classes/admin/useStudents";
import { QueryError } from "@/components/classes/QueryError";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useMaterials } from "@/hooks/useMaterials";
import { isUnlocked } from "@/lib/materials";
import { findLocked, findUnlocked, listAccess } from "./access";
import { ConfirmDialog } from "./ConfirmDialog";
import { SubjectSections } from "./SubjectSections";
import { useChangeAccess } from "./useChangeAccess";

interface AllButtonsProps {
  /** Completes "Unlock all", for screen readers and in the question: "Maths" or "all subjects". */
  of: string;
  studentName: string;
  locked: string[];
  unlocked: string[];
  onChange: (codes: string[], unlock: boolean) => void;
}

/** "Unlock all" and, after a confirmation, "Lock all". */
function AllButtons({ of, studentName, locked, unlocked, onChange }: AllButtonsProps) {
  const [isConfirming, setIsConfirming] = useState(false);
  const lockButton = useRef<HTMLButtonElement>(null);
  const hasNone = unlocked.length === 0;

  return (
    <div className="flex flex-wrap gap-2">
      <Button
        size="sm"
        variant="outline"
        aria-label={`Unlock all: ${of}`}
        aria-disabled={locked.length === 0}
        className="aria-disabled:cursor-default aria-disabled:opacity-50"
        onClick={() => locked.length > 0 && onChange(locked, true)}
      >
        Unlock all
      </Button>
      <Button
        ref={lockButton}
        size="sm"
        variant="outline"
        aria-label={`Lock all: ${of}`}
        aria-disabled={hasNone}
        className="aria-disabled:cursor-default aria-disabled:opacity-50"
        onClick={() => !hasNone && setIsConfirming(true)}
      >
        Lock all
      </Button>
      {isConfirming && (
        <ConfirmDialog
          title={`Lock all files of ${of}?`}
          description={`${studentName} will no longer be able to open them, or to hand in work for them. Personal files stay open.`}
          confirmLabel="Lock all"
          onConfirm={() => onChange(unlocked, false)}
          onClose={() => setIsConfirming(false)}
          returnFocusTo={lockButton}
        />
      )}
    </div>
  );
}

/** A tick for every file of the site that this student can open. */
export function AccessSection({ student }: { student: Student }) {
  const materials = useMaterials();
  const { unlocked, change, isSaving, isSaved } = useChangeAccess(student);

  if (!materials.data) {
    return materials.isError ? (
      <QueryError message="The study materials could not be loaded." onRetry={() => void materials.refetch()} />
    ) : (
      <Skeleton className="h-32 w-full rounded-2xl" role="status" aria-label="Loading the study materials" />
    );
  }

  const subjects = listAccess(materials.data);
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <AllButtons
          of="all subjects"
          studentName={student.name}
          locked={findLocked(subjects.flatMap(({ rows }) => rows), unlocked)}
          // Also codes that are not listed on this page.
          unlocked={[...new Set(unlocked.map((code) => code.trim()).filter(Boolean))]}
          onChange={change}
        />
        <p role="status" className="text-sm font-bold text-slate-700">
          {isSaving ? "Saving..." : isSaved ? "Saved" : ""}
        </p>
      </div>
      <SubjectSections subjects={subjects}>
        {(subject) => (
          <div className="space-y-3">
            <AllButtons
              of={subject.name}
              studentName={student.name}
              locked={findLocked(subject.rows, unlocked)}
              unlocked={findUnlocked(subject, unlocked)}
              onChange={change}
            />
            {subject.rows.map(({ classCode, name, items }) => (
              <fieldset key={classCode ?? name} className="min-w-0 rounded-2xl border border-slate-200 px-4 pb-4 text-sm">
                <legend className="px-1 text-base font-black text-slate-900">
                  {classCode && <span className="text-orange-700">{classCode}</span>} {name}
                </legend>
                <div className="flex flex-wrap gap-x-6 gap-y-1">
                  {items.map(({ code, label }) => (
                    <label key={code} className="flex min-h-9 min-w-0 items-center gap-2 text-slate-900">
                      <input
                        type="checkbox"
                        className="h-4 w-4 shrink-0"
                        checked={isUnlocked(unlocked, code)}
                        onChange={(event) => change([code], event.target.checked)}
                      />
                      <span className="min-w-0 [overflow-wrap:anywhere]">{label}</span>
                    </label>
                  ))}
                </div>
              </fieldset>
            ))}
          </div>
        )}
      </SubjectSections>
    </div>
  );
}
