import { useRef, useState } from "react";
import { BookingPanel } from "./BookingPanel";
import { ClassNotices } from "./CancelledClassNotices";
import { ClassDetailsDialog } from "./ClassDetailsDialog";
import { CANCELLATION_POLICY, localTimeZone } from "./classTimes";
import { NextClassBanner } from "./NextClassBanner";
import { QueryError } from "./QueryError";
import { UpcomingClasses } from "./UpcomingClasses";
import { useOwnClasses } from "./useClasses";

/** An active student's booking page: open times, requesting a class, and their own classes. */
export function ClassCalendar({ userId }: { userId: string }) {
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const openerRef = useRef<HTMLButtonElement | null>(null);
  const titleRef = useRef<HTMLHeadingElement>(null);
  const ownClasses = useOwnClasses(userId);

  return (
    <section
      aria-labelledby="class-calendar-title"
      className="min-w-0 space-y-6 rounded-[2rem] border border-slate-100 bg-white p-4 shadow-sm md:rounded-[3rem] md:p-10"
    >
      <div className="space-y-2">
        <h2
          id="class-calendar-title"
          ref={titleRef}
          tabIndex={-1}
          className="text-2xl font-black uppercase italic tracking-tighter text-slate-900 md:text-3xl"
        >
          Your classes
        </h2>
        <p className="text-sm font-medium text-slate-600">
          Choose a length, a day and a time to request a class. Times are in your local time ({localTimeZone()}).
        </p>
        <p className="text-sm font-bold text-slate-900">{CANCELLATION_POLICY}</p>
      </div>

      {ownClasses.data && (
        <>
          <ClassNotices
            key={userId}
            userId={userId}
            classes={ownClasses.data}
            onLastClosed={() => titleRef.current?.focus()}
          />
          <NextClassBanner classes={ownClasses.data} />
        </>
      )}

      <BookingPanel />

      {ownClasses.isError && (
        <QueryError message="Your classes could not be loaded." onRetry={() => void ownClasses.refetch()} />
      )}
      {ownClasses.isPending && (
        <p role="status" className="text-sm font-medium text-slate-600">
          Loading your classes...
        </p>
      )}
      {ownClasses.data && (
        <UpcomingClasses
          classes={ownClasses.data}
          onOpen={(id, button) => {
            openerRef.current = button;
            setSelectedId(id);
          }}
        />
      )}

      <ClassDetailsDialog
        classRow={ownClasses.data?.find((row) => row.id === selectedId) ?? null}
        onClose={() => setSelectedId(null)}
        onCloseAutoFocus={(event) => {
          event.preventDefault();
          openerRef.current?.focus();
        }}
      />
    </section>
  );
}
