import { useIsMutating, useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { studentFilesKey } from "@/hooks/useStudentFiles";
import { supabase } from "@/integrations/supabase/client";
import { STUDENT_FILES_BUCKET, toStoredFile, type StudentFile, type StudentFileKind } from "@/lib/studentFiles";

/** Removes a file that nothing refers to any more. What the admin asked for is done, also when this fails. */
async function cleanUp(path: string) {
  try {
    const { error } = await supabase.storage.from(STUDENT_FILES_BUCKET).remove([path]);
    if (error) throw error;
  } catch (error) {
    console.error("Could not remove an old file:", error);
  }
}

export interface NewStudentFile {
  /** Must have passed findFileProblem. */
  file: File;
  kind: StudentFileKind;
  /** Both are null when they don't belong to the kind. */
  classCode: string | null;
  title: string | null;
  /** The file that this one takes the place of. */
  replaced?: StudentFile;
}

/** `slot` tells apart what can be changed at the same time, for example "AE1 class notes". */
export function useChangeStudentFiles(studentId: string, slot: string) {
  const queryClient = useQueryClient();
  const mutationKey = ["student-files-change", studentId, slot];

  const options = {
    mutationKey,
    networkMode: "always" as const,
    // Waits for the new list, so that no button for a removed file can be clicked.
    onSettled: () => queryClient.invalidateQueries({ queryKey: studentFilesKey(studentId) }),
  };

  const upload = useMutation({
    ...options,
    mutationFn: async ({ file, kind, classCode, title, replaced }: NewStudentFile) => {
      const stored = toStoredFile(file, studentId);
      const { error: uploadError } = await supabase.storage
        .from(STUDENT_FILES_BUCKET)
        .upload(stored.path, stored.file, { contentType: stored.file.type });
      if (uploadError) throw uploadError;

      const { error } = await supabase
        .from("student_files")
        .upsert(
          { student_id: studentId, kind, class_code: classCode, title, file_path: stored.path },
          { onConflict: "student_id,kind,class_code" },
        );
      if (error) {
        await cleanUp(stored.path);
        throw error;
      }
      if (replaced) await cleanUp(replaced.file_path);
    },
    onSuccess: () => {
      toast.success("File uploaded");
    },
    onError: (error) => {
      console.error("Could not upload the file:", error);
      toast.error("The file could not be uploaded", { description: "Check your connection and try again." });
    },
  });

  const remove = useMutation({
    ...options,
    mutationFn: async (file: StudentFile) => {
      const { error } = await supabase.from("student_files").delete().eq("id", file.id);
      if (error) throw error;
      await cleanUp(file.file_path);
    },
    onSuccess: () => {
      toast.success("File deleted");
    },
    onError: (error) => {
      console.error("Could not delete the file:", error);
      toast.error("The file could not be deleted", { description: "Check your connection and try again." });
    },
  });

  // Counted in the cache, so that a change is still known after closing and opening the subject.
  const isBusy = useIsMutating({ mutationKey }) > 0;

  return { upload, remove, isBusy };
}
