import { Suspense } from "react";
import { NavLink, Outlet, useLocation } from "react-router-dom";
import { LoadErrorBoundary } from "@/components/LoadErrorBoundary";
import { MainLayout } from "@/components/layout/MainLayout";
import { cn } from "@/lib/utils";

// Each section also needs a route inside /admin in App.tsx.
const SECTIONS = [
  { to: "/admin/classes", label: "Manage classes" },
  { to: "/admin/billing", label: "Billing" },
  { to: "/admin/students", label: "Student Menu" },
];

/** Heading and navigation shared by all admin sections. */
const AdminArea = () => {
  const { pathname } = useLocation();

  return (
    <MainLayout>
      <div className="mx-auto max-w-7xl space-y-8 px-4 pb-32 pt-8 md:pt-12">
        <h1 className="text-3xl font-black uppercase italic tracking-tighter text-slate-900 md:text-5xl">
          Admin area
        </h1>
        <nav aria-label="Admin sections" className="flex flex-wrap gap-2 border-b border-slate-200 pb-4">
          {SECTIONS.map(({ to, label }) => (
            <NavLink
              key={to}
              to={to}
              className={({ isActive }) =>
                cn(
                  "rounded-xl px-4 py-2 text-sm font-bold transition-colors",
                  isActive ? "bg-slate-900 text-white" : "text-slate-700 hover:bg-slate-200",
                )
              }
            >
              {label}
            </NavLink>
          ))}
        </nav>
        {/* The key clears a loading error when another section is opened. */}
        <LoadErrorBoundary key={pathname} message="This section could not be loaded. Please reload the page.">
          <Suspense fallback={<p className="py-12 text-center">Loading...</p>}>
            <Outlet />
          </Suspense>
        </LoadErrorBoundary>
      </div>
    </MainLayout>
  );
};

export default AdminArea;
