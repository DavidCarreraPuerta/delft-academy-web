import { ServiceStatus } from "./ServiceStatus";
import { useServiceStatus } from "./useManageClasses";

const COPY = {
  notSetUp: "not set up yet",
  working: (lastRun: string) => `working (last run: ${lastRun})`,
  warning: "some emails about classes may not have been sent.",
  lastWorked: (lastSuccess: string) => `Emails last worked on ${lastSuccess}.`,
  neverWorked: "Emails have not worked yet.",
};

export function EmailStatus() {
  const query = useServiceStatus("class_email_status");
  return <ServiceStatus name="Emails" query={query} copy={COPY} />;
}
