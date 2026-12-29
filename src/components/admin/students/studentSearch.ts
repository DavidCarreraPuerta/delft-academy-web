import type { Student } from "@/components/classes/admin/useStudents";

/** "José  Pérez" and "jose perez" become the same text. */
const simplify = (text: string) =>
  text
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();

/** Finds students by the name the admin sees or by the account name. */
export function searchStudents(students: Student[], search: string) {
  const wanted = simplify(search);
  return students.filter(({ name, accountName }) =>
    [name, accountName].some((candidate) => simplify(candidate).includes(wanted)),
  );
}

/** The ids of students that can't be told apart by the shown name. */
export function findSharedNames(students: Student[]) {
  const idsByName = new Map<string, string[]>();
  for (const { id, name } of students) {
    const key = simplify(name);
    idsByName.set(key, [...(idsByName.get(key) ?? []), id]);
  }
  return new Set([...idsByName.values()].filter((ids) => ids.length > 1).flat());
}
