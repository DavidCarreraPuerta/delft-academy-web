import type { Tables } from "@/integrations/supabase/types";
import { isPdf, type FileRules, type HandInKind } from "./homework";

/** Private storage bucket with the files that the admin uploads for one student. */
export const STUDENT_FILES_BUCKET = "student-files";

export type StudentFileKind = "notes" | "corrected_homework" | "corrected_exercises" | "other";
export type StudentFile = Omit<Tables<"student_files">, "kind"> & { kind: StudentFileKind };

export const correctedKindOf = (handIn: HandInKind): StudentFileKind =>
  handIn === "homework" ? "corrected_homework" : "corrected_exercises";

/** There is at most one file per class and kind. */
export const findClassFile = (files: StudentFile[], kind: StudentFileKind, classCode: string) =>
  files.find((file) => file.kind === kind && file.class_code === classCode);

/** The bucket accepts the same types. */
const MIME_TYPES: Record<string, string> = {
  pdf: "application/pdf",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  png: "image/png",
  doc: "application/msword",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  ppt: "application/vnd.ms-powerpoint",
  pptx: "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  xls: "application/vnd.ms-excel",
  xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
};

/** In lower case and without the dot. Empty when there is none. */
export const extensionOf = (fileName: string) => /\.([a-z0-9]+)$/i.exec(fileName)?.[1].toLowerCase() ?? "";

const MAX_MEGABYTES = 25;

export const PDF_RULES: FileRules = {
  accepts: isPdf,
  maxMegabytes: MAX_MEGABYTES,
  notOneFile: "Please choose one PDF file.",
  wrongType: "Please choose a PDF file.",
};

export const ANY_FILE_RULES: FileRules = {
  accepts: (file) => Object.keys(MIME_TYPES).includes(extensionOf(file.name)),
  maxMegabytes: MAX_MEGABYTES,
  notOneFile: "Please choose one file.",
  wrongType: "Please choose a PDF, image (JPG or PNG), Word, PowerPoint or Excel file.",
};

/** For the "accept" attribute of a file input. */
export const PDF_ACCEPT = "application/pdf,.pdf";
export const ANY_FILE_ACCEPT = Object.keys(MIME_TYPES)
  .map((extension) => `.${extension}`)
  .join(",");

/**
 * A checked file as it is stored: with a random name, and the type that belongs to its extension.
 * Storage goes by the type of the file itself, which can be missing or wrong on some computers.
 */
export function toStoredFile(file: File, studentId: string) {
  const extension = isPdf(file) ? "pdf" : extensionOf(file.name);
  const name = `${crypto.randomUUID()}.${extension}`;
  return { path: `${studentId}/${name}`, file: new File([file], name, { type: MIME_TYPES[extension] }) };
}
