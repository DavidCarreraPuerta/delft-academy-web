import { SUBJECTS } from "@/lib/materials";

/** Comes first in the Student Menu, and starts open. */
export const FIRST_SUBJECT = "Aerospace Engineering";

export const inAdminOrder = <TSubject extends { name: string }>(subjects: TSubject[]) => [
  ...subjects.filter(({ name }) => name === FIRST_SUBJECT),
  ...subjects.filter(({ name }) => name !== FIRST_SUBJECT),
];

export const ADMIN_SUBJECTS = inAdminOrder(SUBJECTS);
