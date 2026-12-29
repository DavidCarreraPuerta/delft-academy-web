import type { ReactNode } from "react";
import { Navigate } from "react-router-dom";
import { useAdminStatus } from "@/hooks/useAdminStatus";

/**
 * Shows its children to admins only. This just hides the page: the database
 * rules are what protect the data.
 */
export const AdminRoute = ({ children }: { children: ReactNode }) => {
  const status = useAdminStatus();

  if (status === "loading") {
    return <div className="flex items-center justify-center h-screen">Loading...</div>;
  }
  if (status === "signed-out") return <Navigate to="/auth" replace />;
  return status === "admin" ? <>{children}</> : <Navigate to="/" replace />;
};
