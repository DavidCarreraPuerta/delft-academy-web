import { useClassMutation } from "@/components/classes/useClasses";
import { supabase } from "@/integrations/supabase/client";
import type { Database } from "@/integrations/supabase/types";

// useClassMutation also refreshes Manage classes, Billing and the list of students,
// which all show these names.

interface NameChange {
  studentId: string;
  /** Null goes back to the account name. */
  name: string | null;
}

export function useChangeName() {
  return useClassMutation(
    async ({ studentId, name }: NameChange) => {
      const table = supabase.from("student_names");
      const { error } =
        name === null
          ? await table.delete().eq("student_id", studentId)
          : await table.upsert({ student_id: studentId, display_name: name });
      if (error) throw new Error(error.message);
    },
    ({ name }) => (name === null ? "The original name is used again" : "Name saved"),
  );
}

export type StatusChange = Database["public"]["Functions"]["set_student_status"]["Args"];

export function useChangeStatus() {
  return useClassMutation(async (change: StatusChange) => {
    const { error } = await supabase.rpc("set_student_status", change);
    if (error) throw new Error(error.message);
  }, "Status saved");
}
