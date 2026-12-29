import { lazy, Suspense } from "react";
import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
// Importación de Vercel Analytics
import { Analytics } from "@vercel/analytics/react";

// 1. Importación del protector de rutas
import { ProtectedRoute } from "./pages/ProtectedRoute";
import { AdminRoute } from "./pages/AdminRoute";

// 2. Importación del componente de Reset de Scroll
import ScrollToTop from "@/components/ScrollToTop";
import { LoadErrorBoundary } from "@/components/LoadErrorBoundary";

// Páginas Base
import Index from "./pages/Index";
import Auth from "./pages/Auth";
import StudentDashboard from "./pages/StudentDashboard";
import Resources from "./pages/Resources";
import FAQ from "./pages/FAQ";
import VirtualEmbassy from "./pages/VirtualEmbassy";
import FirstYear from "./pages/FirstYear";
import BscAdmissions from "./pages/BscAdmissions";
import Syllabus from "./pages/Syllabus";
import Proctortrack from "./pages/Proctortrack";

import { SimulatorRoute } from "./pages/SimulatorRoute";

// Páginas Legales
import LegalNotice from "./pages/LegalNotice";
import PrivacyPolicy from "./pages/PrivacyPolicy";

// Páginas de Proceso
import StudentOnboardingForm from "./pages/StudentOnboardingForm";

const AdminArea = lazy(() => import("./pages/AdminArea"));
const ManageClasses = lazy(() => import("./pages/ManageClasses"));
const Billing = lazy(() => import("./pages/Billing"));
const StudentMenu = lazy(() => import("./pages/StudentMenu"));

const queryClient = new QueryClient();

const App = () => (
  <QueryClientProvider client={queryClient}>
    <TooltipProvider>
      <Toaster />
      <Sonner />
      {/* El componente Analytics se coloca aquí para que funcione en toda la App */}
      <Analytics />
      
      <BrowserRouter>
        {/* Este componente asegura que siempre aterrices al principio de la página */}
        <ScrollToTop />
        
        <Routes>
          {/* --- RUTAS PÚBLICAS --- */}
          <Route path="/" element={<Index />} />
          <Route path="/auth" element={<Auth />} />
          <Route path="/bsc-admissions" element={<BscAdmissions />} />
          <Route path="/first-year" element={<FirstYear />} />
          <Route path="/syllabus" element={<Syllabus view="syllabus" />} />
          <Route path="/exam-exercises" element={<Syllabus view="exercises" />} />
          <Route path="/proctortrack" element={<Proctortrack />} />
          
          {/* Active admission students only; others are sent to /proctortrack */}
          <Route path="/simulator" element={<SimulatorRoute />} />
          
          {/* Páginas de información y legales */}
          <Route path="/faq" element={<FAQ />} />
          <Route path="/resources" element={<Resources />} />
          <Route path="/virtual-embassy" element={<VirtualEmbassy />} />
          <Route path="/legal-notice" element={<LegalNotice />} />
          <Route path="/privacy-policy" element={<PrivacyPolicy />} />
          
          {/* --- RUTAS PROTEGIDAS (Requieren Login) --- */}
          <Route path="/onboarding" element={
            <ProtectedRoute>
              <StudentOnboardingForm />
            </ProtectedRoute>
          } />
          
          {/* Dashboard de éxito (Mensaje de Congratulations) */}
          <Route path="/dashboard" element={
            <ProtectedRoute>
              <StudentDashboard />
            </ProtectedRoute>
          } />

          {/* Admin area; each section is also listed in AdminArea.tsx */}
          <Route path="/admin" element={
            <AdminRoute>
              <LoadErrorBoundary message="This page could not be loaded. Please reload it.">
                <Suspense fallback={<div className="flex items-center justify-center h-screen">Loading...</div>}>
                  <AdminArea />
                </Suspense>
              </LoadErrorBoundary>
            </AdminRoute>
          }>
            <Route index element={<Navigate to="/admin/classes" replace />} />
            <Route path="classes" element={<ManageClasses />} />
            <Route path="billing" element={<Billing />} />
            <Route path="students" element={<StudentMenu />} />
            {/* Old address: the homework is now part of the Student Menu */}
            <Route path="homework" element={<Navigate to="/admin/students" replace />} />
          </Route>
          {/* Old address of the classes section */}
          <Route path="/manage-classes" element={<Navigate to="/admin/classes" replace />} />

          {/* Redirección por defecto para rutas inexistentes */}
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </BrowserRouter>
    </TooltipProvider>
  </QueryClientProvider>
);

export default App;