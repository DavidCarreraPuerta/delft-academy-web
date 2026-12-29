import { useStudentStatus } from "@/hooks/useStudentStatus";

/**
 * Whether the current user is an active BSc Aerospace student, and the enrol button for everyone else.
 * While `isLoading`, `isEnrolled` is not known yet (and false); a failed check counts as not enrolled.
 */
export function useAdmissionAccess() {
  const { userId, isLoading, activeProgramme, enrolPath } = useStudentStatus();

  return {
    userId,
    isLoading,
    isEnrolled: activeProgramme === "bsc-aerospace",
    enrolPath,
    enrolLabel: userId ? "Enrol to Unlock" : "Get Started Now",
  };
}
