import { lazy, Suspense } from "react";
import { Navigate } from "react-router-dom";
import { LoadErrorBoundary } from "@/components/LoadErrorBoundary";
import { useAdmissionAccess } from "@/hooks/useAdmissionAccess";

// Loaded separately, so that the questions are only downloaded by students who may see them.
const SimulatorRoom = lazy(() =>
  import("@/components/enrollment/SimulatorRoom").then((module) => ({ default: module.SimulatorRoom })),
);

const Loading = () => <div className="flex items-center justify-center h-screen">Loading...</div>;

/** The simulator, for active admission students only; everyone else goes to the information page. */
export const SimulatorRoute = () => {
  const { isEnrolled, isLoading } = useAdmissionAccess();

  if (isLoading) return <Loading />;
  if (!isEnrolled) return <Navigate to="/proctortrack" replace />;

  return (
    <LoadErrorBoundary message="The simulator could not be loaded. Please reload the page.">
      <Suspense fallback={<Loading />}>
        <SimulatorRoom />
      </Suspense>
    </LoadErrorBoundary>
  );
};
