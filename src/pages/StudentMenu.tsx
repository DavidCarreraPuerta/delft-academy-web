import { useState } from "react";
import { useSearchParams } from "react-router-dom";
import { RecentHandIns } from "@/components/admin/students/RecentHandIns";
import { StudentPanel } from "@/components/admin/students/StudentPanel";
import { StudentPicker } from "@/components/admin/students/StudentPicker";
import { useStudents } from "@/components/classes/admin/useStudents";
import { QueryError } from "@/components/classes/QueryError";
import { Skeleton } from "@/components/ui/skeleton";

/** Section of the admin area, which provides the page layout. */
const StudentMenu = () => {
  // In the address, so that a refresh keeps the student.
  const [searchParams, setSearchParams] = useSearchParams();
  const studentId = searchParams.get("student");
  const [isFromList, setIsFromList] = useState(false);

  const { data, isPending, isError, refetch } = useStudents();
  const selected = data?.students.find(({ id }) => id === studentId);

  const openStudent = (id: string, fromList: boolean) => {
    setIsFromList(fromList);
    setSearchParams({ student: id });
  };

  return (
    <section aria-labelledby="students-heading" className="space-y-6">
      <div className="space-y-2">
        <h2 id="students-heading" className="text-2xl font-black tracking-tight text-slate-900">
          Student Menu
        </h2>
        <p className="text-sm font-medium text-slate-700">
          A student's work, personal files, status and access. Dates are in Delft time.
        </p>
      </div>

      {isPending && <Skeleton className="h-11 w-full max-w-xl" role="status" aria-label="Loading the students" />}
      {isError && (
        <QueryError
          message={
            data
              ? "The latest changes could not be loaded, so this page may be out of date."
              : "The students could not be loaded."
          }
          onRetry={() => void refetch()}
        />
      )}
      {data?.hasNamesError && (
        <QueryError
          message="The names you chose could not be loaded, so you see the account names."
          onRetry={() => void refetch()}
        />
      )}

      {data && (
        <>
          <StudentPicker students={data.students} selected={selected} onSelect={(id) => openStudent(id, false)} />
          {selected && <StudentPanel key={selected.id} student={selected} takesFocus={isFromList} />}
          {studentId && !selected && (
            <p role="alert" className="text-sm font-medium text-slate-700">
              This student could not be found. Please choose another one.
            </p>
          )}
          {!selected && <RecentHandIns students={data.students} onOpenStudent={(id) => openStudent(id, true)} />}
        </>
      )}
    </section>
  );
};

export default StudentMenu;
