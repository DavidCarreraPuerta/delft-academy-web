import type { Student } from "@/components/classes/admin/useStudents";
import { formatShortDate, handInFileCode, type HandInKind } from "@/lib/homework";
import { correctedKindOf, findClassFile, type StudentFile } from "@/lib/studentFiles";
import { ClassFileButtons } from "./ClassFileButtons";
import { HandInDownload } from "./HandInDownload";
import { ADMIN_SUBJECTS } from "./subjects";
import { SubjectSections } from "./SubjectSections";
import type { HandIn } from "./useHandIns";

const HAND_INS: { kind: HandInKind; label: string }[] = [
  { kind: "homework", label: "Homework" },
  { kind: "exercises", label: "Exercises" },
];

interface FilesByClassProps {
  student: Student;
  files: StudentFile[];
  /** What this student handed in, or null when that could not be loaded. */
  handIns: HandIn[] | null;
  onOpen: (file: StudentFile, name: string) => void;
}

/** For every class: the class notes, what was handed in and its corrections. */
export function FilesByClass({ student, files, handIns, onOpen }: FilesByClassProps) {
  const renderHandIn = (classCode: string, { kind, label }: (typeof HAND_INS)[number]) => {
    const work = `${classCode} ${label}`;
    const handIn = handIns?.find(({ class_code }) => class_code === handInFileCode(classCode, kind));
    const correctedKind = correctedKindOf(kind);
    const corrected = findClassFile(files, correctedKind, classCode);
    const handInText = handIn
      ? `handed in ${formatShortDate(handIn.handed_in_at)}`
      : handIns
        ? "nothing handed in"
        : "not loaded";

    return (
      <li key={kind} className="space-y-2">
        <p>
          <strong className="text-slate-900">{label}</strong> {handInText}
          {corrected && `, corrected ${formatShortDate(corrected.uploaded_at)}`}
        </p>
        <div className="flex flex-wrap items-start gap-2">
          {handIn && <HandInDownload handIn={handIn} work={work} studentName={student.name} />}
          <ClassFileButtons
            student={student}
            classCode={classCode}
            kind={correctedKind}
            work={`${classCode} corrected ${kind}`}
            file={corrected}
            isCorrected
            onOpen={onOpen}
          />
        </div>
      </li>
    );
  };

  return (
    <SubjectSections subjects={ADMIN_SUBJECTS}>
      {({ classes }) => (
        <ul className="space-y-3">
          {classes.map(({ code, name }) => {
            const notes = findClassFile(files, "notes", code);
            return (
              <li key={code} className="space-y-3 rounded-2xl border border-slate-200 p-4 text-sm text-slate-700">
                <h5 className="text-base font-black text-slate-900">
                  <span className="text-orange-700">{code}</span> {name}
                </h5>
                <ul className="space-y-4">
                  <li className="space-y-2">
                    <p>
                      <strong className="text-slate-900">Class notes</strong>{" "}
                      {notes ? `uploaded ${formatShortDate(notes.uploaded_at)}` : "none yet"}
                    </p>
                    <ClassFileButtons
                      student={student}
                      classCode={code}
                      kind="notes"
                      work={`${code} class notes`}
                      file={notes}
                      onOpen={onOpen}
                    />
                  </li>
                  {HAND_INS.map((handInKind) => renderHandIn(code, handInKind))}
                </ul>
              </li>
            );
          })}
        </ul>
      )}
    </SubjectSections>
  );
}
