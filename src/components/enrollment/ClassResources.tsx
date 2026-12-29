import { useEffect } from "react";
import { Lock } from "lucide-react";
import type { HandInKind } from "@/lib/homework";
import type { MaterialFile, MaterialType } from "@/lib/materials";
import type { StudentFile } from "@/lib/studentFiles";
import { cn } from "@/lib/utils";
import { HomeworkUpload } from "./HomeworkUpload";

// The border has the same thickness and radius as the dashed box of HomeworkUpload.
const TILE =
  "flex w-full min-w-0 flex-col items-center justify-center gap-1 rounded-lg border-2 border-slate-300 p-2 text-center text-base";
const CLICKABLE =
  "transition-colors hover:border-orange-500 hover:bg-orange-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-500";

const LockedTile = ({ label, className }: { label: string; className?: string }) => (
  <div className={cn(TILE, "bg-slate-100 text-slate-600", className)}>
    <Lock className="h-5 w-5 shrink-0" aria-hidden="true" />
    <span className="font-semibold">{label}</span>{" "}
    <span className="text-sm font-bold">Locked</span>
  </div>
);

const OpenTile = ({ label, onClick }: { label: string; onClick: () => void }) => (
  <button
    type="button"
    onClick={onClick}
    className={cn(TILE, CLICKABLE, "border-slate-400 bg-white font-semibold text-slate-900")}
  >
    {label}
  </button>
);

interface FileTileProps {
  label: string;
  /** Missing until the file has been added to the materials. */
  file?: MaterialFile;
  missingText?: string;
  hasAccess: (materialId: string) => boolean;
  onOpen: (url: string | null) => void;
}

const FileTile = ({ label, file, missingText = "Coming soon", hasAccess, onOpen }: FileTileProps) => {
  if (!file) {
    return (
      <div className={cn(TILE, "bg-slate-50 text-slate-600")}>
        <span className="font-semibold">{label}</span>{" "}
        <span className="text-sm">{missingText}</span>
      </div>
    );
  }
  if (!hasAccess(file.material.material_id)) return <LockedTile label={label} />;
  return <OpenTile label={label} onClick={() => onOpen(file.material.url)} />;
};

/** "failed" has its own message with a retry button above the classes. */
export type PersonalFilesStatus = "loading" | "failed" | "ready";

const NOTES_MISSING: Record<PersonalFilesStatus, string> = {
  loading: "Loading...",
  failed: "Not loaded",
  ready: "Coming soon",
};

interface ClassResourcesProps extends Pick<FileTileProps, "hasAccess" | "onOpen"> {
  classCode: string;
  kind: HandInKind;
  files: Partial<Record<MaterialType, MaterialFile>>;
  personalStatus: PersonalFilesStatus;
  /** The student's own class notes, which need no unlocking. */
  notes?: StudentFile;
  /** The student's work of this kind, corrected. */
  corrections?: StudentFile;
  onOpenPersonal: (file: StudentFile, name: string) => void;
}

/**
 * The tiles of one class: its homework or exercises with a box to hand them in and,
 * for homework, the class notes and lecture slides beside it on wide screens.
 */
export const ClassResources = ({
  classCode,
  kind,
  files,
  hasAccess,
  onOpen,
  personalStatus,
  notes,
  corrections,
  onOpenPersonal,
}: ClassResourcesProps) => {
  const isHomework = kind === "homework";

  // A file dropped just beside a box would otherwise replace the page. With several
  // classes open this runs once for each, which is harmless.
  useEffect(() => {
    const ignoreFile = (event: DragEvent) => {
      if (event.defaultPrevented || !event.dataTransfer?.types.includes("Files")) return;
      event.preventDefault();
      event.dataTransfer.dropEffect = "none";
    };
    window.addEventListener("dragover", ignoreFile);
    window.addEventListener("drop", ignoreFile);
    return () => {
      window.removeEventListener("dragover", ignoreFile);
      window.removeEventListener("drop", ignoreFile);
    };
  }, []);

  return (
    <ul className={cn("grid grid-cols-1 gap-4 bg-slate-50 p-3 sm:px-6 sm:py-4", isHomework && "lg:grid-cols-3")}>
      {isHomework && (
        <>
          <li className="flex min-h-36 min-w-0">
            {notes ? (
              <OpenTile label="Class notes" onClick={() => onOpenPersonal(notes, `${classCode} Class notes`)} />
            ) : (
              <FileTile
                label="Class notes"
                file={files.N}
                missingText={NOTES_MISSING[personalStatus]}
                hasAccess={hasAccess}
                onOpen={onOpen}
              />
            )}
          </li>
          <li className="flex min-h-36 min-w-0">
            <FileTile label="Lecture slides" file={files.L} hasAccess={hasAccess} onOpen={onOpen} />
          </li>
        </>
      )}
      {/* The smaller gap shows that these two belong together. */}
      <li className={cn("grid min-h-36 min-w-0 grid-cols-2 gap-1.5", !isHomework && "max-w-2xl")}>
        <FileTile
          label={isHomework ? "Homework" : "Exercises"}
          file={isHomework ? files.H : files.E}
          hasAccess={hasAccess}
          onOpen={onOpen}
        />
        <div className="flex min-w-0 flex-col gap-1.5">
          {/* Handing in needs the code of the file (AE1H or AE1E), even while there is no such file yet. */}
          {hasAccess(`${classCode}${isHomework ? "H" : "E"}`) ? (
            <HomeworkUpload classCode={classCode} kind={kind} />
          ) : (
            <LockedTile label="Hand in" className="flex-1 border-dashed" />
          )}
          {corrections && (
            <button
              type="button"
              onClick={() => onOpenPersonal(corrections, `${classCode} corrected ${kind}`)}
              className={cn(
                CLICKABLE,
                "min-h-10 rounded-lg border-2 border-slate-400 bg-white px-2 py-1 text-sm font-bold text-orange-700",
              )}
            >
              See corrections <span className="sr-only">{`${classCode} ${kind}`}</span>
            </button>
          )}
        </div>
      </li>
    </ul>
  );
};
