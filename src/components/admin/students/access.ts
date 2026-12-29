import {
  ALL_TYPES,
  groupMaterials,
  isUnlocked,
  parseMaterialId,
  splitClassFiles,
  TYPE_LABELS,
  type Material,
  type MaterialFile,
  type MaterialType,
} from "@/lib/materials";
import { inAdminOrder } from "./subjects";

export interface AccessItem {
  /** As in profiles.unlocked_materials. */
  code: string;
  label: string;
}

export interface AccessRow {
  /** Missing for files that don't belong to a class. */
  classCode?: string;
  name: string;
  items: AccessItem[];
}

export interface AccessSubject {
  name: string;
  rows: AccessRow[];
}

/** These can be unlocked for every class, also before the file exists: H and E open the hand-in box. */
const ALWAYS_LISTED: MaterialType[] = ["L", "H", "E"];

const toItem = ({ material, label }: MaterialFile): AccessItem => ({
  code: String(material.material_id ?? "").trim(),
  label,
});

const toItems = (files: MaterialFile[]) => files.map(toItem).filter(({ code }) => code !== "");

/** Everything that can be locked and unlocked, by subject and class. */
export function listAccess(materials: Material[]): AccessSubject[] {
  const { subjects, other } = groupMaterials(materials, ALL_TYPES, true);
  const rowsOfOther = (files: MaterialFile[]): AccessRow[] =>
    files.length > 0 ? [{ name: "Other", items: toItems(files) }] : [];

  const bySubject = inAdminOrder(subjects).map((subject) => ({
    name: subject.name,
    rows: [
      ...subject.classes.map(({ code, name, files }) => {
        const { main, extra } = splitClassFiles(files, ALWAYS_LISTED);
        const always = ALWAYS_LISTED.map((type) => {
          const file = main[type];
          return file ? toItem(file) : { code: `${code}${type}`, label: TYPE_LABELS[type] };
        });
        return { classCode: code, name, items: [...always, ...toItems(extra)] };
      }),
      ...rowsOfOther(subject.other),
    ],
  }));
  return other.length > 0 ? [...bySubject, { name: "Other", rows: rowsOfOther(other) }] : bySubject;
}

const codesOf = (rows: AccessRow[]) => rows.flatMap(({ items }) => items.map(({ code }) => code));

/** The listed codes that are still locked. */
export const findLocked = (rows: AccessRow[], unlocked: string[]) => [
  ...new Set(codesOf(rows).filter((code) => !isUnlocked(unlocked, code))),
];

/** The unlocked codes of a subject, including those of files that are not listed (any more). */
export function findUnlocked({ rows }: AccessSubject, unlocked: string[]) {
  const listed = codesOf(rows);
  const classCodes = rows.map(({ classCode }) => classCode);
  return [...new Set(unlocked.map((code) => code.trim()))].filter((code) => {
    const parsed = parseMaterialId(code);
    return listed.includes(code) || (parsed !== null && classCodes.includes(parsed.classCode));
  });
}
