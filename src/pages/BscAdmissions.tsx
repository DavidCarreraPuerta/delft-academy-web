"use client";

import { useState } from "react";
import { differenceInCalendarDays } from "date-fns";
import { MainLayout } from "@/components/layout/MainLayout";
import { 
  Timer, ChevronDown, Users, Lock,
  BookOpen, PencilLine, ShieldCheck, ArrowRight, AlertCircle
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { useNavigate } from "react-router-dom";
import { useAdmissionAccess } from "@/hooks/useAdmissionAccess";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { Skeleton } from "@/components/ui/skeleton";
import { BookingCalendar } from "@/components/booking/BookingCalendar";
import { ClassCalendar } from "@/components/classes/ClassCalendar";
import { LockedBookingPreview } from "@/components/classes/LockedBookingPreview";
import { EnrollmentStatusBanner } from "@/components/enrollment/EnrollmentStatusBanner";
import { nextExamDate } from "@/lib/examDate";
import { cn } from "@/lib/utils";

import heroStudent from "@/assets/hero-student.png";

const BscAdmissions = () => {
  const navigate = useNavigate();
  const today = new Date();
  const daysLeft = differenceInCalendarDays(nextExamDate(today), today);
  const { userId, isEnrolled, isLoading, enrolLabel, enrolPath } = useAdmissionAccess();
  // Waits for the check, so that active students never see the locked version flash by.
  const isLocked = !isLoading && !isEnrolled;
  const [showWaitlistModal, setShowWaitlistModal] = useState(false);

  const handleCtaClick = () => navigate(enrolPath);

  const trainingPillars = [
    // Hidden for now, kept for later use (its click branch and waitlist Dialog are still in place below)
    // { id: 'mentorship', title: "1:1 Expert Sessions", desc: "Personalized coaching with high-ranking TU Delft seniors.", icon: <Users className="w-6 h-6" /> },
    { id: 'syllabus', title: "Syllabus Summaries, Class Notes & Homework", desc: "Theory summaries, class notes and homework.", icon: <BookOpen className="w-6 h-6" /> },
    { id: 'exercises', title: "Exam Exercises", desc: "High-level practice problems.", icon: <PencilLine className="w-6 h-6" /> },
    { id: 'proctor', title: "Proctortrack Simulator", desc: "Practice in the exact technical environment of the exam.", icon: <ShieldCheck className="w-6 h-6" /> }
  ];

  // Active students: working cards and the booking page. Everyone else: hero, locked cards and a locked preview.
  return (
    <MainLayout>
      <div className="max-w-7xl mx-auto space-y-20 pt-8 md:pt-12 pb-32 px-4">

        {/* HERO */}
        {isLocked && (
        <header className="bg-white rounded-[4rem] p-8 md:p-14 shadow-sm border border-slate-100 mt-2 overflow-hidden relative">
          <div className="flex flex-col md:flex-row items-center gap-12 relative z-10">
            <div className="flex-1 text-center md:text-left space-y-8">
              <div className="flex flex-col md:flex-row gap-4 items-center md:items-start">
                <div className="inline-flex items-center gap-3 bg-orange-500 text-white px-6 py-3 rounded-2xl shadow-lg transform -rotate-1">
                  <Timer className="w-6 h-6 animate-pulse" />
                  <span className="text-xl md:text-2xl font-black italic">
                    {daysLeft} Days until Entrance Exam
                  </span>
                </div>
                <EnrollmentStatusBanner />
              </div>
              
              <h1 className="text-4xl md:text-[5.5rem] font-black text-slate-900 leading-[0.9] uppercase italic tracking-tighter">
                Guarantee your <br />
                <span className="text-[#00a6d6] not-italic">TU Delft Admission.</span>
              </h1>

              <div className="flex flex-col sm:flex-row gap-4 justify-center md:justify-start">
                <Button onClick={handleCtaClick} className="bg-slate-900 text-white px-10 h-16 rounded-2xl font-black uppercase tracking-widest shadow-xl group flex items-center gap-3">
                  {enrolLabel}
                  <ArrowRight className="w-5 h-5 group-hover:translate-x-1 transition-transform" />
                </Button>
              </div>
            </div>
            <div className="flex-1 w-full max-w-md hidden md:block">
                <img src={heroStudent} alt="Student" className="w-full h-auto rounded-[3.5rem] shadow-2xl border-8 border-slate-50" />
            </div>
          </div>
        </header>
        )}

        {/* PILLARS SECTION */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
          {trainingPillars.map((box) => (
            <div 
              key={box.id}
              role={isLocked ? "group" : undefined}
              aria-disabled={isLocked || undefined}
              aria-labelledby={isLocked ? `pillar-${box.id}` : undefined}
              // Only active students can open the cards, so nothing happens while the status loads either
              onClick={isEnrolled ? () => {
                // 1. Mentorship
                if (box.id === 'mentorship') {
                  setShowWaitlistModal(true);
                }

                // 2. Syllabus y ejercicios: cada uno a su página
                if (box.id === 'syllabus') {
                  navigate('/syllabus');
                }
                if (box.id === 'exercises') {
                  navigate('/exam-exercises');
                }

                // 3. Proctor: Lleva a la página del simulador
                if (box.id === 'proctor') {
                  navigate('/proctortrack');
                }
              } : undefined}
              className={cn(
                "p-8 rounded-[3rem] border-2 transition-all duration-300 flex flex-col relative min-h-[320px] overflow-hidden",
                isLocked ? "bg-slate-100 border-slate-200" : "bg-white border-slate-100 shadow-sm",
                isEnrolled && "group cursor-pointer hover:shadow-md"
              )}
            >
              <div className={cn(
                "w-14 h-14 rounded-[1.2rem] flex items-center justify-center mb-6 transition-colors",
                isLocked ? "bg-slate-200 text-slate-500" : "bg-slate-100 text-[#00a6d6] group-hover:bg-[#00a6d6] group-hover:text-white"
              )}>
                {box.icon}
              </div>
              <h4
                id={`pillar-${box.id}`}
                className={cn(
                  "text-xl font-black mb-4 uppercase italic tracking-tighter leading-tight",
                  isLocked ? "text-slate-600" : "text-slate-900"
                )}
              >
                {box.title}
              </h4>
              <p className={cn("font-bold uppercase text-[11px] leading-tight", isLocked ? "text-slate-600" : "text-slate-500")}>{box.desc}</p>
              <div className={cn("mt-auto pt-4 border-t flex justify-end", isLocked ? "border-slate-300" : "border-slate-100")}>
                {isLocked ? (
                  <span className="flex h-5 items-center gap-2 text-xs font-black uppercase tracking-widest text-slate-700">
                    <Lock className="w-4 h-4" aria-hidden="true" />
                    Enrol to unlock
                  </span>
                ) : (
                  <ChevronDown className="w-5 h-5 text-slate-300 group-hover:text-orange-500 transition-colors" />
                )}
              </div>
            </div>
          ))}
        </div>

        {/* BOOKING */}
        {isLoading && (
          <Skeleton
            role="status"
            aria-label="Loading class booking"
            className="h-[36rem] w-full rounded-[2rem] md:rounded-[3rem]"
          />
        )}
        {isLocked && <LockedBookingPreview actionLabel={enrolLabel} onAction={handleCtaClick} />}
        {isEnrolled && <ClassCalendar userId={userId} />}

        {/* MODAL ÚNICO DE ALTA DEMANDA (PARA EL PILAR MENTORSHIP) */}
        <Dialog open={showWaitlistModal} onOpenChange={setShowWaitlistModal}>
          <DialogContent className="max-w-4xl p-0 rounded-[3rem] bg-white border-none shadow-2xl overflow-hidden">
            <DialogTitle className="sr-only">Booking Waitlist Status</DialogTitle>
            <div className="relative">
              {/* Fondo difuminado */}
              <div className="p-8 blur-[10px] opacity-20 grayscale pointer-events-none">
                  <BookingCalendar mode="admissions" />
              </div>
              {/* Mensaje superpuesto exacto */}
              <div className="absolute inset-0 z-50 flex items-center justify-center p-6 text-slate-900">
                  <div className="bg-white/95 backdrop-blur-md border border-orange-200 p-10 rounded-[2.5rem] shadow-2xl max-w-lg text-center space-y-6 transform -rotate-1">
                     <div className="w-16 h-16 bg-orange-50 text-orange-500 rounded-full flex items-center justify-center mx-auto mb-2">
                        <AlertCircle className="w-8 h-8" />
                     </div>
                     <h3 className="text-2xl font-black uppercase italic leading-tight text-slate-900">
                        High Demand Notice
                     </h3>
                     <p className="text-slate-600 font-bold text-sm uppercase leading-relaxed tracking-tight">
                        We are very sorry but due to high demand your Tutor has no available slots to book at this moment. 
                        <span className="block mt-4 text-slate-900 font-black bg-orange-50 p-3 rounded-xl">
                           You are on the waiting list and will be informed as soon as new slots are available.
                        </span>
                     </p>
                     <Button 
                        onClick={() => setShowWaitlistModal(false)} 
                        className="bg-slate-900 text-white rounded-xl px-10 h-12 uppercase font-black text-xs hover:bg-[#00a6d6] transition-colors"
                     >
                        Acknowledge
                     </Button>
                  </div>
              </div>
            </div>
          </DialogContent>
        </Dialog>
      </div>
    </MainLayout>
  );
};

export default BscAdmissions;