import { ArrowLeft } from "lucide-react";
import { Link, NavLink } from "react-router-dom";
import { cn } from "@/lib/utils";

const PAGES = [
  { to: "/syllabus", label: "Syllabus, Notes & Homework" },
  { to: "/exam-exercises", label: "Exam Exercises" },
  { to: "/proctortrack", label: "Proctortrack Simulator" },
];

/** Way back to Admission Prep and the switch between its pages. */
export const AdmissionPagesHeader = () => (
  <div className="space-y-6">
    <Link
      to="/bsc-admissions"
      className="inline-flex items-center gap-2 text-xs font-black uppercase tracking-widest text-slate-500 hover:text-[#00a6d6] transition-colors"
    >
      <ArrowLeft className="w-4 h-4" aria-hidden="true" />
      Back to Admission Prep
    </Link>
    <nav aria-label="Study materials" className="flex flex-col gap-2 sm:flex-row sm:flex-wrap">
      {PAGES.map(({ to, label }) => (
        <NavLink
          key={to}
          to={to}
          className={({ isActive }) =>
            cn(
              "flex min-h-11 items-center rounded-xl border px-5 py-2 text-sm font-bold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-500 focus-visible:ring-offset-2",
              isActive
                ? "border-slate-900 bg-slate-900 text-white"
                : "border-slate-200 bg-white text-slate-700 hover:border-orange-500 hover:text-orange-700",
            )
          }
        >
          {label}
        </NavLink>
      ))}
    </nav>
  </div>
);
