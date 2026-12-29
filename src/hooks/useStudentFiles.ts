import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import type { StudentFile } from "@/lib/studentFiles";

/** The student's id keeps one account's files from being shown to another. */
export const studentFilesKey = (studentId: string | null | undefined) => ["student-files", studentId];

/** All personal files of one student, the newest first. Loads nothing without a student. */
export function useStudentFiles(studentId: string | null | undefined) {
  return useQuery({
    queryKey: studentFilesKey(studentId),
    enabled: Boolean(studentId),
    staleTime: 60_000,
    retry: 1,
    networkMode: "always",
    queryFn: async () => {
      // Explicit filter: an admin is allowed to read everybody's files.
      const { data, error } = await supabase
        .from("student_files")
        .select("*")
        .eq("student_id", studentId)
        .order("uploaded_at", { ascending: false });
      if (error) throw new Error(error.message);
      return data as StudentFile[];
    },
  });
}
