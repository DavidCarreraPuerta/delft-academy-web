import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import type { Material } from "@/lib/materials";

/** All rows of the materials table: the same list for everybody. */
export function useMaterials() {
  return useQuery({
    queryKey: ["materials"],
    retry: 1,
    // Without a connection the request should fail, not wait: waiting would look like loading forever.
    networkMode: "always",
    queryFn: async () => {
      const { data, error } = await supabase.from("materials").select("*").order("material_id");
      if (error) throw error;
      return (data ?? []) as Material[];
    },
  });
}
