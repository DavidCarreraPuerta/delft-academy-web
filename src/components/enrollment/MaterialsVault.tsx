"use client";

import { useState, type ReactNode } from "react";
import * as AccordionPrimitive from "@radix-ui/react-accordion";
import { BookOpen, ChevronDown, Loader2, Lock } from "lucide-react";
import { toast } from "sonner";
import { useMaterials } from "@/hooks/useMaterials";
import { opensOnSite, useOpenStudentFile } from "@/hooks/useOpenStudentFile";
import { useSessionUserId } from "@/hooks/useSessionUserId";
import { useStudentFiles } from "@/hooks/useStudentFiles";
import { supabase } from "@/lib/supabase";
import { cn } from "@/lib/utils";
import type { HandInKind } from "@/lib/homework";
import {
  ALL_TYPES,
  groupMaterials,
  isUnlocked,
  splitClassFiles,
  TYPE_LABELS,
  type Material,
  type MaterialFile,
  type MaterialType,
} from "@/lib/materials";
import { correctedKindOf, findClassFile, type StudentFile } from "@/lib/studentFiles";
import { Accordion, AccordionContent, AccordionItem } from "@/components/ui/accordion";
import { QueryError } from "@/components/classes/QueryError";
import { ClassResources, type PersonalFilesStatus } from "./ClassResources";
import { PdfViewer } from "./PdfViewer";

export type MaterialsView = "all" | "syllabus" | "exercises";

interface ViewSettings {
  heading: string;
  /** Last part of the heading, in orange. */
  accent: string;
  types: MaterialType[];
  /** Files with an unrecognised material_id are listed under "Other". */
  showsOther: boolean;
  /** Shows tiles for each class instead of a plain list: the types with a tile, and what can be handed in. */
  tiles?: { types: MaterialType[]; handIn: HandInKind };
}

const VIEWS: Record<MaterialsView, ViewSettings> = {
  all: { heading: "Syllabus Summaries", accent: "& Exam Exercises", types: ALL_TYPES, showsOther: true },
  syllabus: {
    heading: "Syllabus Summaries, Class Notes",
    accent: "& Homework",
    types: ["L", "N", "H"],
    showsOther: true,
    tiles: { types: ["L", "N", "H"], handIn: "homework" },
  },
  exercises: {
    heading: "Exam",
    accent: "Exercises",
    types: ["E", "T"],
    showsOther: false,
    tiles: { types: ["E"], handIn: "exercises" },
  },
};

interface MaterialsVaultProps {
  profile?: { unlocked_materials?: unknown } | null;
  view?: MaterialsView;
}

// Si no hay perfil o no hay materiales desbloqueados, acceso denegado pero sin error
const hasAccess = (profile: MaterialsVaultProps["profile"], materialId: string) =>
  isUnlocked(profile?.unlocked_materials, materialId);

const countFiles = (count: number) => `${count} ${count === 1 ? "file" : "files"}`;

const FILE_BUTTON =
  "flex min-h-12 w-full items-center gap-3 rounded-lg border border-slate-200 bg-white px-4 py-2 text-left text-base text-slate-900 transition-colors hover:border-orange-500 hover:bg-orange-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-500";

interface DropdownTriggerProps {
  heading: "h3" | "h4";
  className: string;
  children: ReactNode;
}

/** Like AccordionTrigger, but with a heading level that fits the nesting. */
const DropdownTrigger = ({ heading: Heading, className, children }: DropdownTriggerProps) => (
  <AccordionPrimitive.Header asChild>
    <Heading className="flex">
      <AccordionPrimitive.Trigger
        className={cn(
          "flex min-w-0 flex-1 items-center gap-3 px-4 text-left transition-colors sm:px-6",
          "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-orange-500",
          "[&[data-state=open]>svg]:rotate-180",
          className,
        )}
      >
        {children}
        <ChevronDown className="h-5 w-5 shrink-0 text-orange-500 transition-transform duration-200" aria-hidden="true" />
      </AccordionPrimitive.Trigger>
    </Heading>
  </AccordionPrimitive.Header>
);

const SubjectBar = ({ name, fileCount, children }: { name: string; fileCount: number; children: ReactNode }) => (
  <AccordionItem value={name} className="overflow-hidden rounded-xl border-none bg-white shadow-md">
    <DropdownTrigger heading="h3" className="border-b-2 border-orange-500 bg-slate-900 py-4 text-white hover:bg-slate-800">
      <span className="min-w-0 flex-1 text-base font-black uppercase italic tracking-wide sm:text-lg">{name}</span>{" "}
      <span className="shrink-0 rounded-full bg-orange-700 px-3 py-1 text-xs font-bold">{countFiles(fileCount)}</span>
    </DropdownTrigger>
    <AccordionContent className="p-0">{children}</AccordionContent>
  </AccordionItem>
);

const ClassTitle = ({ code, name }: { code?: string; name: string }) => (
  <>
    {code && <span className="mr-2 font-black text-orange-700">{code}</span>}{" "}
    {name}
  </>
);

/** The files that the admin uploaded for this student outside any class. */
const YourFiles = ({ files, onOpen }: { files: StudentFile[]; onOpen: (file: StudentFile, name: string) => void }) => (
  <section aria-labelledby="your-files-heading" className="overflow-hidden rounded-xl bg-white shadow-md">
    <h3
      id="your-files-heading"
      className="border-b-2 border-orange-500 px-4 py-4 text-base font-black uppercase italic tracking-wide text-slate-900 sm:px-6 sm:text-lg"
    >
      Your files
    </h3>
    <ul className="space-y-2 bg-slate-50 p-3 sm:px-6 sm:py-4">
      {files.map((file) => (
        <li key={file.id}>
          <button type="button" onClick={() => onOpen(file, file.title)} className={FILE_BUTTON}>
            <BookOpen className="h-5 w-5 shrink-0 text-orange-500" aria-hidden="true" />
            <span className="min-w-0 flex-1 font-semibold [overflow-wrap:anywhere]">{file.title}</span>{" "}
            <span className="shrink-0 text-sm font-bold text-orange-700">{opensOnSite(file) ? "Open" : "Download"}</span>
          </button>
        </li>
      ))}
    </ul>
  </section>
);

const ClassRow = ({ code, name, children, fileCount, emptyText = "Coming soon" }: {
  code?: string;
  name: string;
  fileCount: number;
  /** Shown when there are no files. */
  emptyText?: string;
  children: ReactNode;
}) => (
  <AccordionItem value={code ?? name} className="border-slate-200 last:border-b-0">
    <DropdownTrigger heading="h4" className="py-4 text-slate-900 hover:bg-orange-50">
      <span className="min-w-0 flex-1 text-base font-bold"><ClassTitle code={code} name={name} /></span>{" "}
      <span className="shrink-0 text-sm font-medium text-slate-600">
        {fileCount > 0 ? countFiles(fileCount) : emptyText}
      </span>
    </DropdownTrigger>
    <AccordionContent className="p-0">{children}</AccordionContent>
  </AccordionItem>
);

export const MaterialsVault = ({ profile, view = "all" }: MaterialsVaultProps) => {
  const [activePdf, setActivePdf] = useState<string | null>(null);
  const { heading, accent, types, showsOther, tiles } = VIEWS[view];

  const { data: materials, isError, refetch } = useMaterials();

  // Loaded once and shared by all classes. The dashboard has no place for personal files.
  const userId = useSessionUserId();
  const ownFiles = useStudentFiles(tiles ? userId : null);
  const personalFiles = tiles && ownFiles.data ? ownFiles.data : [];
  const otherFiles = view === "syllabus" ? personalFiles.filter(({ kind }) => kind === "other") : [];
  const personalStatus: PersonalFilesStatus =
    !tiles || userId === null || ownFiles.data ? "ready" : ownFiles.isError ? "failed" : "loading";
  const { openFile, pdfUrl, closePdf } = useOpenStudentFile();

  /** The student's own files that this page shows in a class. */
  const personalFilesOf = (classCode: string) => ({
    notes: tiles?.types.includes("N") ? findClassFile(personalFiles, "notes", classCode) : undefined,
    corrections: tiles ? findClassFile(personalFiles, correctedKindOf(tiles.handIn), classCode) : undefined,
  });
  const countPersonal = (classCode: string) => Object.values(personalFilesOf(classCode)).filter(Boolean).length;

  // Función para obtener la llave segura de Supabase
  const handleOpenPdf = async (itemUrl: string | null) => {
    try {
      // Extraemos el nombre del archivo de la ruta (ej: "materials/tema1.pdf" -> "tema1.pdf")
      const fileName = itemUrl?.split('/').pop();
      if (!fileName) throw new Error("The material has no file address");

      const { data, error } = await supabase.storage
        .from('materials')
        .createSignedUrl(fileName, 60);
      if (error) throw error;

      setActivePdf(data.signedUrl);
    } catch (err) {
      console.error("Could not open the file:", err);
      // Storage gives the same kind of answer for a refused file and a missing one.
      toast.error("This file could not be opened", {
        description: "You may not have access to it yet. If you should, check your connection and try again, or contact your tutor.",
      });
    }
  };

  const renderFiles = (files: MaterialFile[]) => (
    <ul className="space-y-2 bg-slate-50 p-3 sm:px-6 sm:py-4">
      {files.map(({ material, label }) => (
        <li key={material.material_id}>
          {hasAccess(profile, material.material_id) ? (
            <button
              type="button"
              onClick={() => handleOpenPdf(material.url)}
              className={FILE_BUTTON}
            >
              <BookOpen className="h-5 w-5 shrink-0 text-orange-500" aria-hidden="true" />
              <span className="min-w-0 flex-1 break-words font-semibold">{label}</span>{" "}
              <span className="shrink-0 text-sm font-bold text-orange-700">Open</span>
            </button>
          ) : (
            <div className="flex min-h-12 items-center gap-3 rounded-lg border border-slate-200 bg-slate-100 px-4 py-2 text-base text-slate-600">
              <Lock className="h-5 w-5 shrink-0" aria-hidden="true" />
              <span className="min-w-0 flex-1 break-words font-semibold">{label}</span>{" "}
              <span className="shrink-0 text-sm font-bold">Locked</span>
            </div>
          )}
        </li>
      ))}
    </ul>
  );

  const renderTiles = (classCode: string, files: MaterialFile[]) => {
    const { notes, corrections } = personalFilesOf(classCode);
    // The student's own notes take the tile, so the shared ones go below.
    const { main, extra } = notes
      ? splitClassFiles(
          files.map((file) => (file.label === TYPE_LABELS.N ? { ...file, label: "Class notes (shared)" } : file)),
          tiles.types.filter((type) => type !== "N"),
        )
      : splitClassFiles(files, tiles.types);
    return (
      <>
        <ClassResources
          classCode={classCode}
          kind={tiles.handIn}
          files={main}
          hasAccess={(materialId) => hasAccess(profile, materialId)}
          onOpen={handleOpenPdf}
          personalStatus={personalStatus}
          notes={notes}
          corrections={corrections}
          onOpenPersonal={openFile}
        />
        {extra.length > 0 && renderFiles(extra)}
      </>
    );
  };

  const renderBars = (loaded: Material[]) => {
    const { subjects, other } = groupMaterials(loaded, types, showsOther);
    return (
      <Accordion type="multiple" className="space-y-4">
        {subjects.map((subject) => (
          <SubjectBar
            key={subject.name}
            name={subject.name}
            fileCount={subject.classes.reduce((sum, { code }) => sum + countPersonal(code), subject.fileCount)}
          >
            <Accordion type="multiple">
              {subject.classes.map(({ code, name, files }) =>
                tiles || files.length > 0 ? (
                  <ClassRow
                    key={code}
                    code={code}
                    name={name}
                    fileCount={files.length + countPersonal(code)}
                    emptyText={personalStatus === "ready" ? undefined : ""}
                  >
                    {tiles ? renderTiles(code, files) : renderFiles(files)}
                  </ClassRow>
                ) : (
                  // Nothing to open yet, so this row is not a dropdown
                  <div
                    key={code}
                    className="flex items-center gap-3 border-b border-slate-200 px-4 py-4 last:border-b-0 sm:px-6"
                  >
                    <h4 className="min-w-0 flex-1 text-base font-bold text-slate-600">
                      <ClassTitle code={code} name={name} />
                    </h4>
                    <span className="shrink-0 text-sm font-medium text-slate-600">Coming soon</span>
                  </div>
                ),
              )}
              {subject.other.length > 0 && (
                <ClassRow name="Other" fileCount={subject.other.length}>
                  {renderFiles(subject.other)}
                </ClassRow>
              )}
            </Accordion>
          </SubjectBar>
        ))}
        {other.length > 0 && (
          <SubjectBar name="Other" fileCount={other.length}>
            {renderFiles(other)}
          </SubjectBar>
        )}
      </Accordion>
    );
  };

  return (
    <div className="space-y-6 pb-12 max-w-[1600px] mx-auto sm:px-2">
      <style dangerouslySetInnerHTML={{ __html: `@media print { body { display: none !important; } }` }} />

      <div className="flex flex-col border-l-4 border-orange-500 pl-4 mt-4">
        <h2 className="text-2xl sm:text-3xl font-black text-slate-900 uppercase italic tracking-tighter leading-none">
          {heading} <span className="text-orange-500">{accent}</span>
        </h2>
        {/* Aviso estratégico para usuarios no logueados */}
        {!profile && (
          <p className="text-sm font-bold text-orange-700 mt-2">
            🔒 Public Preview: Enroll in the program to unlock full access to all materials.
          </p>
        )}
      </div>

      {personalStatus === "failed" && (
        <QueryError message="Your personal files could not be loaded." onRetry={() => void ownFiles.refetch()} />
      )}
      {otherFiles.length > 0 && <YourFiles files={otherFiles} onOpen={openFile} />}

      {materials ? (
        renderBars(materials)
      ) : isError ? (
        <QueryError message="The study materials could not be loaded." onRetry={() => refetch()} />
      ) : (
        <div
          role="status"
          className="flex h-64 items-center justify-center font-black text-orange-700 uppercase tracking-widest text-sm"
        >
          <Loader2 className="w-6 h-6 animate-spin mr-3" aria-hidden="true" /> Initializing Vault...
        </div>
      )}

      {activePdf && <PdfViewer url={activePdf} onClose={() => setActivePdf(null)} />}
      {pdfUrl && <PdfViewer url={pdfUrl} onClose={closePdf} asksFeedback={false} />}
    </div>
  );
};
