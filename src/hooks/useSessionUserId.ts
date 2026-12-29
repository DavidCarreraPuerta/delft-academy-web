import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";

/** The signed-in user's id: undefined while loading, null when signed out. */
export function useSessionUserId() {
  const [userId, setUserId] = useState<string | null | undefined>(undefined);

  useEffect(() => {
    supabase.auth
      .getSession()
      .then(({ data: { session } }) => setUserId(session?.user.id ?? null))
      .catch(() => setUserId(null));

    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      setUserId(session?.user.id ?? null);
    });

    return () => subscription.unsubscribe();
  }, []);

  return userId;
}
