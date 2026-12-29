import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import type { Tables } from "@/integrations/supabase/types";
import { unlockedCodesOf } from "@/lib/materials";
import { CLASSES_KEY } from "../useClasses";
import { loadAllRows } from "./useBilling";
import { nameOf } from "./useManageClasses";

export interface Student {
  id: string;
  /** The name chosen in the Student Menu, or else the account name. */
  name: string;
  accountName: string;
  email: string;
  isActive: boolean;
  programme: string | null;
  /** Codes of the files that the student can open. */
  unlocked: string[];
}

export interface StudentList {
  students: Student[];
  /** The chosen names could not be loaded, so all names are account names. */
  hasNamesError: boolean;
}

type Profile = Pick<
  Tables<"profiles">,
  "user_id" | "first_name" | "last_name" | "email" | "enrollment_status" | "target_programme" | "unlocked_materials"
>;

export const STUDENTS_KEY = [CLASSES_KEY, "students"];

const loadProfiles = () =>
  loadAllRows<Profile>((from, to) =>
    supabase
      .from("profiles")
      .select(
        "user_id, first_name, last_name, email, enrollment_status, target_programme, unlocked_materials",
        { count: "exact" },
      )
      .order("user_id")
      .range(from, to),
  );

/** Null when they can't be loaded. */
const loadChosenNames = async () => {
  try {
    const rows = await loadAllRows<Tables<"student_names">>((from, to) =>
      supabase
        .from("student_names")
        .select("student_id, display_name", { count: "exact" })
        .order("student_id")
        .range(from, to),
    );
    return new Map(rows.map((row) => [row.student_id, row.display_name]));
  } catch (error) {
    console.error("Could not load the chosen names:", error);
    return null;
  }
};

/** Everybody with a profile, sorted by name. */
export function useStudents({ enabled = true } = {}) {
  return useQuery({
    queryKey: STUDENTS_KEY,
    retry: 1,
    enabled,
    queryFn: async (): Promise<StudentList> => {
      const [profiles, chosenNames] = await Promise.all([loadProfiles(), loadChosenNames()]);
      const students = profiles.map((profile) => {
        const accountName = nameOf(profile);
        return {
          id: profile.user_id,
          name: chosenNames?.get(profile.user_id) ?? accountName,
          accountName,
          email: profile.email ?? "",
          // The other statuses, "pending" and "requested", both mean inactive.
          isActive: profile.enrollment_status === "active",
          programme: profile.target_programme || null,
          unlocked: unlockedCodesOf(profile.unlocked_materials),
        };
      });
      return {
        students: students.sort((a, b) => a.name.localeCompare(b.name) || a.email.localeCompare(b.email)),
        hasNamesError: chosenNames === null,
      };
    },
  });
}
