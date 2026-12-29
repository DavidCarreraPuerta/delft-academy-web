import { useMutation, useMutationState, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { STUDENTS_KEY, type Student, type StudentList } from "@/components/classes/admin/useStudents";
import { supabase } from "@/integrations/supabase/client";
import type { Database } from "@/integrations/supabase/types";

type AccessChange = Database["public"]["Functions"]["set_material_access"]["Args"];

const applyChange = (unlocked: string[], { _codes, _unlocked }: AccessChange) => {
  const others = unlocked.filter((code) => !_codes.includes(code.trim()));
  return _unlocked ? [...others, ..._codes] : others;
};

/**
 * Locks and unlocks files. `unlocked` already includes changes that are still being saved;
 * a change that fails drops out of it by itself, which undoes the tick.
 */
export function useChangeAccess(student: Student) {
  const queryClient = useQueryClient();
  const mutationKey = ["student-access", student.id];

  const { mutate, isSuccess } = useMutation({
    mutationKey,
    // One at a time, so that the answers arrive in the order of the ticks.
    scope: { id: mutationKey.join("-") },
    networkMode: "always",
    mutationFn: async (change: AccessChange) => {
      const { data, error } = await supabase.rpc("set_material_access", change);
      if (error) throw new Error(error.message);
      return (data ?? []) as string[];
    },
    onSuccess: async (unlocked, { _student_id }) => {
      // A list that was requested before this change would undo it on screen.
      await queryClient.cancelQueries({ queryKey: STUDENTS_KEY });
      queryClient.setQueryData<StudentList>(
        STUDENTS_KEY,
        (list) =>
          list && {
            ...list,
            students: list.students.map((item) => (item.id === _student_id ? { ...item, unlocked } : item)),
          },
      );
    },
    onError: (error) => {
      console.error("Could not change the access:", error);
      toast.error("The access could not be changed", { description: error.message });
    },
    onSettled: () => {
      // After the last change, which still counts here, checks what the database has.
      if (queryClient.isMutating({ mutationKey }) === 1) {
        void queryClient.invalidateQueries({ queryKey: STUDENTS_KEY });
      }
    },
  });

  const pending = useMutationState({
    filters: { mutationKey, status: "pending" },
    select: (mutation) => mutation.state.variables as AccessChange,
  });

  return {
    unlocked: pending.reduce(applyChange, student.unlocked),
    change: (codes: string[], unlock: boolean) =>
      mutate({ _student_id: student.id, _codes: codes, _unlocked: unlock }),
    isSaving: pending.length > 0,
    isSaved: pending.length === 0 && isSuccess,
  };
}
