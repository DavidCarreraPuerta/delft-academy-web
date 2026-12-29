import { useState, useEffect } from "react";
import { AdmissionPagesHeader } from "@/components/layout/AdmissionPagesHeader";
import { MainLayout } from "@/components/layout/MainLayout";
import { MaterialsVault, type MaterialsView } from "@/components/enrollment/MaterialsVault";
import { supabase } from "@/integrations/supabase/client";

/** Shows /syllabus and /exam-exercises, which differ only in the files they list. */
const Syllabus = ({ view = "syllabus" }: { view?: Exclude<MaterialsView, "all"> }) => {
  const [profile, setProfile] = useState<any>(null);

  useEffect(() => {
    const getProfile = async () => {
      const { data: { session } } = await supabase.auth.getSession();
      if (session) {
        const { data } = await supabase
          .from('profiles')
          .select('*')
          .eq('user_id', session.user.id)
          .single();
        setProfile(data);
      }
    };
    getProfile();
  }, []);

  return (
    <MainLayout>
      <div className="max-w-7xl mx-auto space-y-8 px-4 pt-8 md:pt-12 pb-10">
        <AdmissionPagesHeader />
        {/* Ahora le pasamos el profile. Si es null, sale bloqueado. Si existe, abre los PDF del alumno */}
        {/* The key closes the dropdowns and any open file when switching pages */}
        <MaterialsVault key={view} view={view} profile={profile} />
      </div>
    </MainLayout>
  );
};

export default Syllabus;
