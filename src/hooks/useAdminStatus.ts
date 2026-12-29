import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useSessionUserId } from "@/hooks/useSessionUserId";

export type AdminStatus = "loading" | "signed-out" | "not-admin" | "admin";

/**
 * Whether the current user is an admin; a failed check counts as "not-admin".
 * Only for deciding what to show: the database rules are what protect the data.
 */
export function useAdminStatus(): AdminStatus {
  const userId = useSessionUserId();

  const { status, data: isAdmin } = useQuery({
    // The user id keeps one user's answer from being used for another.
    queryKey: ["is-admin", userId],
    enabled: Boolean(userId),
    // The sidebar asks on every page, so the answer is reused for a while.
    staleTime: 5 * 60_000,
    retry: false,
    // A brief connection problem shouldn't close a page the admin is working on.
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("user_roles")
        .select("role")
        .eq("user_id", userId)
        .eq("role", "admin");
      if (error) throw new Error(error.message);
      return Boolean(data?.length);
    },
  });

  if (userId === null) return "signed-out";
  if (userId === undefined || status === "pending") return "loading";
  return status === "success" && isAdmin ? "admin" : "not-admin";
}
