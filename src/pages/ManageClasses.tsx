import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { AllClassesTab } from "@/components/classes/admin/AllClassesTab";
import { CancellationsTab } from "@/components/classes/admin/CancellationsTab";
import { EmailStatus } from "@/components/classes/admin/EmailStatus";
import { GoogleSyncStatus } from "@/components/classes/admin/GoogleSyncStatus";
import { RequestsTab } from "@/components/classes/admin/RequestsTab";
import { TimeOffTab } from "@/components/classes/admin/TimeOffTab";
import { WeeklyHoursTab } from "@/components/classes/admin/WeeklyHoursTab";

const TABS = [
  { value: "requests", label: "Requests", Content: RequestsTab },
  { value: "calendar", label: "Calendar", Content: AllClassesTab },
  { value: "cancellations", label: "Cancellations", Content: CancellationsTab },
  { value: "hours", label: "Weekly hours", Content: WeeklyHoursTab },
  { value: "time-off", label: "Time off", Content: TimeOffTab },
];

/** Section of the admin area, which provides the page layout. */
const ManageClasses = () => (
  <section aria-labelledby="manage-classes-heading" className="space-y-6">
    <h2 id="manage-classes-heading" className="text-2xl font-black tracking-tight text-slate-900">
      Manage classes
    </h2>
    <div className="space-y-2">
      <GoogleSyncStatus />
      <EmailStatus />
    </div>
    <Tabs defaultValue="requests">
      <TabsList className="h-auto flex-wrap justify-start gap-1 rounded-2xl bg-slate-200 text-slate-700">
        {TABS.map(({ value, label }) => (
          <TabsTrigger key={value} value={value} className="rounded-xl font-bold">
            {label}
          </TabsTrigger>
        ))}
      </TabsList>
      {TABS.map(({ value, Content }) => (
        <TabsContent
          key={value}
          value={value}
          className="mt-4 rounded-[2rem] border border-slate-100 bg-white p-4 shadow-sm md:p-10"
        >
          <Content />
        </TabsContent>
      ))}
    </Tabs>
  </section>
);

export default ManageClasses;
