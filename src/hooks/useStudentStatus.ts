import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useSessionUserId } from "@/hooks/useSessionUserId";

/**
 * Whether the current user is an active student, on any programme. One lookup is shared by the whole page.
 * While `isLoading`, `isActive` is not known yet (and false); a failed check counts as not active.
 * Only for deciding what to show: the database rules are what protect the data.
 */
export function useStudentStatus() {
  const userId = useSessionUserId();

  const { status, data: profile, isFetching } = useQuery({
    // The user id keeps one user's answer from being used for another.
    queryKey: ["student-status", userId],
    enabled: Boolean(userId),
    staleTime: 5 * 60_000,
    retry: false,
    // Without a connection the check should fail, not wait: waiting would look like loading forever.
    networkMode: "always",
    // Checking again in the background could close the simulator in the middle of an exam.
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("profiles")
        .select("enrollment_status, target_programme")
        .eq("user_id", userId)
        .single();
      if (error) throw new Error(error.message);
      return data;
    },
  });

  // An expired answer is checked again before it is used, so that also counts as loading.
  const isLoading = userId === undefined || (userId !== null && (status === "pending" || isFetching));
  const isActive = !isLoading && status === "success" && profile?.enrollment_status === "active";

  return {
    userId,
    isLoading,
    isActive,
    /** The programme of an active student. */
    activeProgramme: isActive ? (profile.target_programme as string | null) : null,
    /** Where enrolment and consultation buttons lead. */
    enrolPath: userId ? "/onboarding" : "/auth",
  };
}
