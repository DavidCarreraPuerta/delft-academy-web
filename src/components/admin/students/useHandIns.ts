import { useQuery } from "@tanstack/react-query";
import { loadAllRows } from "@/components/classes/admin/useBilling";
import { supabase } from "@/integrations/supabase/client";
import type { Database } from "@/integrations/supabase/types";

export type HandIn = Database["public"]["Functions"]["list_homework"]["Returns"][number];

/** Files are stored as <student id>/<file code>.pdf. */
export const studentIdOf = (handIn: HandIn) => handIn.file_path.split("/")[0];

/** Homework and exercises handed in by all students, the newest first. */
export function useHandIns() {
  return useQuery({
    queryKey: ["homework", "all-students"],
    retry: 1,
    queryFn: () =>
      loadAllRows<HandIn>((from, to) =>
        supabase
          .rpc("list_homework", {}, { count: "exact" })
          .order("handed_in_at", { ascending: false })
          .order("file_path")
          .range(from, to),
      ),
  });
}
