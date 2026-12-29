import { ServiceStatus } from "./ServiceStatus";
import { useServiceStatus } from "./useManageClasses";

const COPY = {
  notSetUp: "not connected yet",
  working: (lastRun: string) => `up to date (last sync: ${lastRun})`,
  warning: "Google Calendar may be out of date.",
  lastWorked: (lastSuccess: string) => `It last worked on ${lastSuccess}.`,
  neverWorked: "It has not worked yet.",
};

export function GoogleSyncStatus() {
  const query = useServiceStatus("google_sync_status");
  return <ServiceStatus name="Google Calendar" query={query} copy={COPY} />;
}
