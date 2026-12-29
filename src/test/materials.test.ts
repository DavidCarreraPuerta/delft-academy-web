import { describe, expect, it } from "vitest";
import { ALL_TYPES, cleanTitle, groupMaterials, parseMaterialId, type Material } from "@/lib/materials";

const material = (material_id: string, subject: string | null = null, title = `${material_id}.pdf`): Material => ({
  material_id,
  title,
  url: `materials/${title}`,
  subject,
});

describe("parseMaterialId", () => {
  it.each([
    ["AE2E", { classCode: "AE2", type: "E", number: null }],
    ["M1L", { classCode: "M1", type: "L", number: null }],
    ["M5T", { classCode: "M5", type: "T", number: null }],
    ["PH3N", { classCode: "PH3", type: "N", number: null }],
    ["PH1H", { classCode: "PH1", type: "H", number: null }],
    ["AE2E2", { classCode: "AE2", type: "E", number: 2 }],
    ["AE7L12", { classCode: "AE7", type: "L", number: 12 }],
    ["  ae2e2 ", { classCode: "AE2", type: "E", number: 2 }],
  ])("reads %j", (id, expected) => {
    expect(parseMaterialId(id)).toEqual(expected);
  });

  it.each(["AE8E", "M0L", "XX1L", "AE2X", "AE2", "AE2EE", "AE2E0", "AE2E-2", "AE 2E", "E", "", null])(
    "does not recognise %j",
    (id) => {
      expect(parseMaterialId(id as string)).toBeNull();
    },
  );
});

describe("cleanTitle", () => {
  it.each([
    ["Formula_Sheet.pdf", "Formula Sheet"],
    ["  Extra__practice .PDF ", "Extra practice"],
    ["", "X1"],
    [null, "X1"],
  ])("turns %j into %j", (title, expected) => {
    expect(cleanTitle({ title, material_id: "X1" })).toBe(expected);
  });
});

describe("groupMaterials", () => {
  const labelsOf = (rows: Material[], code: string) =>
    groupMaterials(rows, ALL_TYPES, true)
      .subjects.flatMap((subject) => subject.classes)
      .find((item) => item.code === code)!
      .files.map((file) => file.label);

  it("lists every subject and class in the agreed order, even without files", () => {
    const { subjects, other } = groupMaterials([], ALL_TYPES, true);

    expect(subjects.map(({ name, classes }) => [name, classes.map(({ code }) => code).join(" ")])).toEqual([
      ["Maths", "M1 M2 M3 M4 M5 M6 M7"],
      ["Physics", "PH1 PH2 PH3"],
      ["Aerospace Engineering", "AE1 AE2 AE3 AE4 AE5 AE6 AE7"],
    ]);
    expect(subjects.every(({ fileCount }) => fileCount === 0)).toBe(true);
    expect(other).toEqual([]);
  });

  it("orders the files of a class by type and number", () => {
    const rows = ["M1H", "M1E10", "M1N", "M1E2", "M1T", "M1E", "M1L"].map((id) => material(id));

    expect(labelsOf(rows, "M1")).toEqual([
      "Lecture", "Exercises", "Exercises 2", "Exercises 10", "Level test", "Class notes", "Homework",
    ]);
  });

  it("goes by the class in the material_id when the subject is missing", () => {
    expect(labelsOf([material("AE2E", null)], "AE2")).toEqual(["Exercises"]);
  });

  it("keeps only the requested types", () => {
    const rows = ["M1L", "M1E", "M1T"].map((id) => material(id));
    const [maths] = groupMaterials(rows, ["E", "T"], false).subjects;

    expect(maths.classes[0].files.map(({ material }) => material.material_id)).toEqual(["M1E", "M1T"]);
    expect(maths.fileCount).toBe(2);
  });

  it("puts unrecognised files under Other, in their subject when it is known", () => {
    const rows = [
      material("AE8E", " aerospace engineering "),
      material("misc", "Chemistry", "Lab_Safety.pdf"),
      material("loose", null),
    ];
    const { subjects, other } = groupMaterials(rows, ["L"], true);

    expect(subjects[2].other.map(({ label }) => label)).toEqual(["AE8E"]);
    expect(subjects[2].fileCount).toBe(1);
    expect(other.map(({ label }) => label)).toEqual(["Lab Safety", "loose"]);
  });

  it("leaves unrecognised files out when they are not wanted", () => {
    const { subjects, other } = groupMaterials([material("AE8E", "Maths"), material("misc")], ["E"], false);

    expect(subjects[0].fileCount).toBe(0);
    expect(other).toEqual([]);
  });
});
