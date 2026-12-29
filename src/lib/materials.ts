/** A row of the materials table. */
export interface Material {
  material_id: string;
  title: string | null;
  url: string | null;
  subject?: string | null;
}

export type MaterialType = "L" | "E" | "T" | "N" | "H";

/** The order of the keys is also the order of the files within a class. */
export const TYPE_LABELS: Record<MaterialType, string> = {
  L: "Lecture",
  E: "Exercises",
  T: "Level test",
  N: "Class notes",
  H: "Homework",
};

export const ALL_TYPES = Object.keys(TYPE_LABELS) as MaterialType[];

interface ClassInfo {
  code: string;
  name: string;
}

/** To add a class, add it here; its files are then recognised by their material_id. */
export const SUBJECTS: { name: string; classes: ClassInfo[] }[] = [
  {
    name: "Maths",
    classes: [
      { code: "M1", name: "Functions and Graphs" },
      { code: "M2", name: "Algebraic Solving" },
      { code: "M3", name: "Differentials" },
      { code: "M4", name: "Integrals" },
      { code: "M5", name: "Trigonometry" },
      { code: "M6", name: "Geometry" },
      { code: "M7", name: "Vectors" },
    ],
  },
  {
    name: "Physics",
    classes: [
      { code: "PH1", name: "Mechanics" },
      { code: "PH2", name: "Electricity and Magnetism" },
      { code: "PH3", name: "Waves and Vibrations" },
    ],
  },
  {
    name: "Aerospace Engineering",
    classes: [
      { code: "AE1", name: "How Aircraft Fly" },
      { code: "AE2", name: "Aerodynamics" },
      { code: "AE3", name: "Flight Mechanics I" },
      { code: "AE4", name: "Flight Mechanics II" },
      { code: "AE5", name: "Structures and Materials" },
      { code: "AE6", name: "Space I" },
      { code: "AE7", name: "Space II" },
    ],
  },
];

const CLASS_NAMES = new Map(
  SUBJECTS.flatMap((subject) => subject.classes.map(({ code, name }): [string, string] => [code, name])),
);

/** Gives undefined for an unknown class. */
export const classNameOf = (code: string) => CLASS_NAMES.get(code);

export interface ParsedMaterialId {
  classCode: string;
  type: MaterialType;
  /** Set when a class has several files of one type, as in AE2E2. */
  number: number | null;
}

/** Reads a material_id such as AE2E or AE2E2. Gives null for an unknown class, type or format. */
export function parseMaterialId(materialId: string): ParsedMaterialId | null {
  const match = /^([A-Z]+\d+)([LETNH])([1-9]\d*)?$/.exec(String(materialId ?? "").trim().toUpperCase());
  if (!match || !CLASS_NAMES.has(match[1])) return null;
  return {
    classCode: match[1],
    type: match[2] as MaterialType,
    number: match[3] ? Number(match[3]) : null,
  };
}

/** The codes in profiles.unlocked_materials, which can be a list or text. */
export const unlockedCodesOf = (raw: unknown): string[] => {
  if (!raw) return [];
  return Array.isArray(raw)
    ? raw.map(String)
    : String(raw)
        .replace(/[[\]"']/g, "")
        .split(",")
        .map((code) => code.trim());
};

/** Whether a student with these unlocked codes can open a file. */
export const isUnlocked = (raw: unknown, materialId: string) =>
  unlockedCodesOf(raw).includes(String(materialId).trim());

/** "Formula_Sheet.pdf" -> "Formula Sheet" */
export function cleanTitle({ title, material_id }: Pick<Material, "title" | "material_id">): string {
  const cleaned = (title ?? "")
    .trim()
    .replace(/\.pdf$/i, "")
    .replace(/[_\s]+/g, " ")
    .trim();
  return cleaned || String(material_id ?? "").trim() || "Untitled file";
}

export interface MaterialFile {
  material: Material;
  label: string;
}

export interface MaterialClass extends ClassInfo {
  files: MaterialFile[];
}

/** Picks the main file (AE1L) of each type that has a tile; all others, such as AE1L2, are extra. */
export function splitClassFiles(files: MaterialFile[], tileTypes: MaterialType[]) {
  const main: Partial<Record<MaterialType, MaterialFile>> = {};
  const extra: MaterialFile[] = [];
  for (const file of files) {
    const parsed = parseMaterialId(file.material.material_id);
    if (parsed && parsed.number === null && tileTypes.includes(parsed.type) && !main[parsed.type]) {
      main[parsed.type] = file;
    } else {
      extra.push(file);
    }
  }
  return { main, extra };
}

export interface MaterialSubject {
  name: string;
  classes: MaterialClass[];
  /** Files of this subject whose material_id is not recognised. */
  other: MaterialFile[];
  fileCount: number;
}

export interface GroupedMaterials {
  subjects: MaterialSubject[];
  /** Unrecognised files without a known subject. */
  other: MaterialFile[];
}

const normalise = (subject?: string | null) => (subject ?? "").trim().toLowerCase();

/** Sorts files into subjects and classes, keeping only the given types and, if wanted, unrecognised files. */
export function groupMaterials(
  materials: Material[],
  types: MaterialType[],
  includeUnrecognised: boolean,
): GroupedMaterials {
  const recognised: (MaterialFile & { parsed: ParsedMaterialId })[] = [];
  const unrecognised: MaterialFile[] = [];

  for (const material of materials) {
    const parsed = parseMaterialId(material.material_id);
    if (!parsed) {
      if (includeUnrecognised) unrecognised.push({ material, label: cleanTitle(material) });
    } else if (types.includes(parsed.type)) {
      const label = TYPE_LABELS[parsed.type] + (parsed.number ? ` ${parsed.number}` : "");
      recognised.push({ material, label, parsed });
    }
  }

  recognised.sort(
    (a, b) =>
      ALL_TYPES.indexOf(a.parsed.type) - ALL_TYPES.indexOf(b.parsed.type) ||
      (a.parsed.number ?? 0) - (b.parsed.number ?? 0),
  );

  const subjects = SUBJECTS.map(({ name, classes }) => {
    const classesWithFiles = classes.map((item) => ({
      ...item,
      files: recognised.filter(({ parsed }) => parsed.classCode === item.code),
    }));
    const other = unrecognised.filter(({ material }) => normalise(material.subject) === normalise(name));
    const fileCount = classesWithFiles.reduce((sum, { files }) => sum + files.length, other.length);
    return { name, classes: classesWithFiles, other, fileCount };
  });

  const knownSubjects = SUBJECTS.map(({ name }) => normalise(name));
  return {
    subjects,
    other: unrecognised.filter(({ material }) => !knownSubjects.includes(normalise(material.subject))),
  };
}
