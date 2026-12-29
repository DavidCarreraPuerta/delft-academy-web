import { useState } from "react";
import { nameOf } from "@/components/classes/admin/useManageClasses";
import type { Student } from "@/components/classes/admin/useStudents";
import { QueryError } from "@/components/classes/QueryError";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { formatShortDate, parseHandInFileCode } from "@/lib/homework";
import { HandInDownload } from "./HandInDownload";
import { studentIdOf, useHandIns, type HandIn } from "./useHandIns";

const FIRST_SHOWN = 10;

interface HandInItemProps {
  handIn: HandIn;
  /** Missing for a deleted account. */
  student?: Student;
  onOpenStudent: (studentId: string) => void;
}

function HandInItem({ handIn, student, onOpenStudent }: HandInItemProps) {
  const { classCode, kindLabel } = parseHandInFileCode(handIn.class_code);
  const work = `${classCode} ${kindLabel}`;
  const hasAccount = handIn.first_name || handIn.last_name || handIn.email;
  const studentName = student?.name ?? (hasAccount ? nameOf(handIn) : "Deleted account");

  return (
    <li className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 p-4 text-sm text-slate-700">
      <div className="min-w-0 flex-1 basis-40 [overflow-wrap:anywhere]">
        {student ? (
          <button
            type="button"
            onClick={() => onOpenStudent(student.id)}
            className="rounded text-left text-base font-black text-slate-900 underline decoration-orange-500 underline-offset-4 hover:text-orange-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-500"
          >
            {studentName}
          </button>
        ) : (
          <p className="text-base font-black text-slate-900">{studentName}</p>
        )}
        <p>{`${work} · ${formatShortDate(handIn.handed_in_at)}`}</p>
      </div>
      <HandInDownload handIn={handIn} work={work} studentName={studentName} />
    </li>
  );
}

interface RecentHandInsProps {
  students: Student[];
  onOpenStudent: (studentId: string) => void;
}

/** What students handed in, the newest first. */
export function RecentHandIns({ students, onOpenStudent }: RecentHandInsProps) {
  const handIns = useHandIns();
  const [showsAll, setShowsAll] = useState(false);
  const all = handIns.data ?? [];
  const shown = showsAll ? all : all.slice(0, FIRST_SHOWN);

  return (
    <section
      aria-labelledby="recent-heading"
      className="space-y-4 rounded-[2rem] border border-slate-100 bg-white p-4 shadow-sm md:p-8"
    >
      <h3 id="recent-heading" className="text-lg font-black text-slate-900">
        Recently handed in
      </h3>
      {handIns.isPending && (
        <Skeleton className="h-32 w-full rounded-2xl" role="status" aria-label="Loading homework and exercises" />
      )}
      {handIns.isError && (
        <QueryError
          message={
            handIns.data
              ? "The latest files could not be loaded, so this list may be out of date."
              : "The homework and exercises could not be loaded."
          }
          onRetry={() => void handIns.refetch()}
        />
      )}
      {handIns.data?.length === 0 && (
        <p className="text-sm font-medium text-slate-700">Nothing has been handed in yet.</p>
      )}
      {all.length > 0 && (
        <>
          <p className="text-sm text-slate-700">
            These files come from students, so open them with the same care as an email attachment.
          </p>
          <ul className="space-y-3">
            {shown.map((handIn) => (
              <HandInItem
                key={handIn.file_path}
                handIn={handIn}
                student={students.find(({ id }) => id === studentIdOf(handIn))}
                onOpenStudent={onOpenStudent}
              />
            ))}
          </ul>
          {all.length > FIRST_SHOWN && (
            <Button size="sm" variant="outline" aria-expanded={showsAll} onClick={() => setShowsAll(!showsAll)}>
              {showsAll ? "Show fewer" : `Show all ${all.length}`}
            </Button>
          )}
        </>
      )}
    </section>
  );
}
