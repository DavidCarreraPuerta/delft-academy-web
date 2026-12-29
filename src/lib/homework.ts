/** Private storage bucket with one PDF per student, class and kind: see handInFileCode. */
export const HOMEWORK_BUCKET = "homework";

/** What students can hand in. Also used in texts, as in "your homework". */
export type HandInKind = "homework" | "exercises";

/** The database uses the same names: <user id>/AE1.pdf for homework and <user id>/AE1E.pdf for exercises. */
export const handInFileCode = (classCode: string, kind: HandInKind) =>
  kind === "homework" ? classCode : `${classCode}E`;

/** The opposite of handInFileCode: "AE1E" are the exercises of AE1. */
export function parseHandInFileCode(fileCode: string): { classCode: string; kindLabel: "Homework" | "Exercises" } {
  const match = /^([A-Z]+\d+)E$/.exec(fileCode);
  return match ? { classCode: match[1], kindLabel: "Exercises" } : { classCode: fileCode, kindLabel: "Homework" };
}

/** Which files are accepted somewhere, and what to say about the others. */
export interface FileRules {
  accepts: (file: File) => boolean;
  /** The storage bucket has the same limit. */
  maxMegabytes: number;
  notOneFile: string;
  wrongType: string;
}

export const isPdf = (file: File) => file.type === "application/pdf" || /\.pdf$/i.test(file.name);

const HAND_IN_RULES: FileRules = {
  accepts: isPdf,
  maxMegabytes: 10,
  notOneFile: "Please hand in one PDF file.",
  wrongType: "Only PDF files can be handed in.",
};

const PDF_START = "%PDF-";

const readStart = (file: File) =>
  new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error);
    reader.readAsText(file.slice(0, PDF_START.length));
  });

/** Says why these files can't be used, or gives null when they are a single good file. */
export async function findFileProblem(files: File[], rules: FileRules = HAND_IN_RULES): Promise<string | null> {
  if (files.length !== 1) return rules.notOneFile;
  const [file] = files;
  if (!rules.accepts(file)) return rules.wrongType;
  if (file.size === 0) return "This file is empty.";
  if (file.size > rules.maxMegabytes * 1024 * 1024) return `This file is larger than ${rules.maxMegabytes} MB.`;
  if (!isPdf(file)) return null;
  try {
    if ((await readStart(file)) !== PDF_START) return "This file is not a valid PDF.";
  } catch {
    return "This file could not be read. Please try again.";
  }
  return null;
}

const DELFT_DAY = new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Amsterdam", day: "numeric", month: "long" });

/** For example "29 December", in Delft time. */
export const formatHandInDay = (moment: string) => DELFT_DAY.format(new Date(moment));

const DELFT_SHORT_DAY = new Intl.DateTimeFormat("en-GB", {
  timeZone: "Europe/Amsterdam",
  day: "numeric",
  month: "short",
  year: "numeric",
});

/** For example "29 Dec 2026", in Delft time. */
export const formatShortDate = (moment: string) => DELFT_SHORT_DAY.format(new Date(moment));

/** A file name without characters that could break it or a link. */
export const fileNameOf = (text: string, extension = "pdf") =>
  `${text
    .replace(/[^\p{L}\p{M}\p{N} .,_'@-]/gu, " ")
    .replace(/\s+/g, " ")
    .slice(0, 100)
    .trim()}.${extension}`;

/** For example "AE1 Exercises - Ana Smith.pdf". */
export const downloadNameOf = (work: string, studentName: string) => fileNameOf(`${work} - ${studentName}`);
