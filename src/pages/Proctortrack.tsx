import { AdmissionPagesHeader } from "@/components/layout/AdmissionPagesHeader";
import { MainLayout } from "@/components/layout/MainLayout";
import { ProctorSimulatorIntro } from "@/components/enrollment/ProctorSimulatorIntro";
import { useAdmissionAccess } from "@/hooks/useAdmissionAccess";

const Proctortrack = () => {
  const { isEnrolled, isLoading, enrolLabel, enrolPath } = useAdmissionAccess();

  return (
    <MainLayout>
      <div className="max-w-7xl mx-auto space-y-8 pt-8 md:pt-12 pb-32 px-4">
        <AdmissionPagesHeader />

        <ProctorSimulatorIntro
          access={isLoading ? "loading" : isEnrolled ? "open" : "locked"}
          enrolLabel={enrolLabel}
          enrolPath={enrolPath}
        />
      </div>
    </MainLayout>
  );
};

export default Proctortrack;
