import { useQuery } from "@tanstack/react-query";
import { subDays } from "date-fns";
import { supabase } from "@/integrations/supabase/client";
import type { Tables, TablesInsert, TablesUpdate } from "@/integrations/supabase/types";
import { CLASSES_KEY, useClassMutation, type ClassRow, type ClassStatus } from "../useClasses";

export type AvailabilityRow = Tables<"class_availability">;
export type TimeOffRow = Tables<"class_time_off">;
export type ManagedClass = ClassRow & { studentName: string };

type StudentProfile = Pick<Tables<"profiles">, "user_id" | "first_name" | "last_name" | "email">;

/** How far back classes stay visible in the calendar and the cancellations. */
const DAYS_BACK = 90;

/** The name of the student's own account, or else the email. */
export const nameOf = (profile: Omit<StudentProfile, "user_id"> | undefined) =>
  [profile?.first_name, profile?.last_name].map((name) => name?.trim()).filter(Boolean).join(" ") ||
  profile?.email ||
  "Student";

export interface StudentNames {
  /** The name chosen in the Student Menu, or else the account name. */
  studentName: string;
  /** For invoices, so that a nickname never ends up on one by accident. */
  accountName: string;
  studentEmail: string | null;
}

/**
 * Adds the student's name and email to each row. If they can't be loaded the
 * rows are still returned, as "Student", unless `required` is set. Without the
 * chosen names, the account names are used.
 */
export async function withStudentNames<TRow extends { student_id: string }>(
  rows: TRow[],
  { required = false } = {},
): Promise<(TRow & StudentNames)[]> {
  if (rows.length === 0) return [];

  // classes has no foreign key to profiles, so the names need their own queries.
  const ids = [...new Set(rows.map((row) => row.student_id))];
  const [profiles, chosenNames] = await Promise.all([
    supabase.from("profiles").select("user_id, first_name, last_name, email").in("user_id", ids),
    supabase.from("student_names").select("student_id, display_name").in("student_id", ids),
  ]);
  if (profiles.error && required) throw new Error(profiles.error.message);
  if (chosenNames.error) console.error("Could not load the chosen names:", chosenNames.error);

  const profileOf = new Map(((profiles.data ?? []) as StudentProfile[]).map((row) => [row.user_id, row]));
  const chosenNameOf = new Map(
    ((chosenNames.data ?? []) as Tables<"student_names">[]).map((row) => [row.student_id, row.display_name]),
  );
  return rows.map((row) => {
    const profile = profileOf.get(row.student_id);
    const accountName = nameOf(profile);
    return {
      ...row,
      studentName: chosenNameOf.get(row.student_id) ?? accountName,
      accountName,
      studentEmail: profile?.email ?? null,
    };
  });
}

/** Pending and confirmed classes of all students, sorted by start time. */
export function useManagedClasses() {
  return useQuery({
    queryKey: [CLASSES_KEY, "managed"],
    retry: 1,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("classes")
        .select("*")
        .in("status", ["pending", "confirmed"])
        .gte("ends_at", subDays(new Date(), DAYS_BACK).toISOString())
        .order("starts_at");
      if (error) throw new Error(error.message);
      return withStudentNames(data as ClassRow[]);
    },
  });
}

/** Cancelled classes of all students, the latest class first. */
export function useCancelledClasses() {
  return useQuery({
    queryKey: [CLASSES_KEY, "cancelled"],
    retry: 1,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("classes")
        .select("*")
        .eq("status", "cancelled")
        .gte("starts_at", subDays(new Date(), DAYS_BACK).toISOString())
        .order("starts_at", { ascending: false });
      if (error) throw new Error(error.message);
      return withStudentNames(data as ClassRow[]);
    },
  });
}

interface ClassUpdate {
  id: string;
  /** The status the admin saw. Nothing is saved if it changed meanwhile. */
  expectedStatus: ClassStatus;
  changes: Omit<TablesUpdate<"classes">, "status"> & { status?: ClassStatus };
}

export function useUpdateClass(successMessage: string) {
  return useClassMutation(async ({ id, expectedStatus, changes }: ClassUpdate) => {
    const { data, error } = await supabase
      .from("classes")
      .update(changes)
      .eq("id", id)
      .eq("status", expectedStatus)
      .select("id");
    if (error) throw new Error(error.message);
    if (!data?.length) {
      throw new Error("Nothing was saved: this class was withdrawn or changed in the meantime.");
    }
  }, successMessage);
}

export function useWeeklyHours() {
  return useQuery({
    queryKey: [CLASSES_KEY, "weekly-hours"],
    retry: 1,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("class_availability")
        .select("*")
        .order("weekday")
        .order("start_time");
      if (error) throw new Error(error.message);
      return data as AvailabilityRow[];
    },
  });
}

export function useTimeOff() {
  return useQuery({
    queryKey: [CLASSES_KEY, "time-off"],
    retry: 1,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("class_time_off")
        .select("*")
        .gte("ends_at", new Date().toISOString())
        .order("starts_at");
      if (error) throw new Error(error.message);
      return data as TimeOffRow[];
    },
  });
}

/** Whether a background service works. Its table is missing until the service is set up. */
export function useServiceStatus(table: "google_sync_status" | "class_email_status") {
  return useQuery({
    queryKey: [CLASSES_KEY, table],
    // The next refresh is the retry.
    retry: false,
    refetchInterval: 60_000,
    queryFn: async () => {
      const { data, error } = await supabase
        .from(table)
        .select("last_run_at, last_success_at, last_error")
        .maybeSingle();
      if (error) throw new Error(error.message);
      return data as Omit<Tables<"google_sync_status" | "class_email_status">, "id"> | null;
    },
  });
}

export function useAddWeeklyHours() {
  return useClassMutation(async (row: TablesInsert<"class_availability">) => {
    const { error } = await supabase.from("class_availability").insert(row);
    if (error) throw new Error(error.message);
  }, "Weekly hours added");
}

export function useAddTimeOff() {
  return useClassMutation(async (row: TablesInsert<"class_time_off">) => {
    const { error } = await supabase.from("class_time_off").insert(row);
    if (error) throw new Error(error.message);
  }, "Time off added");
}

function useDeleteRow(table: "class_availability" | "class_time_off", successMessage: string) {
  return useClassMutation(async (id: string) => {
    const { data, error } = await supabase.from(table).delete().eq("id", id).select("id");
    if (error) throw new Error(error.message);
    if (!data?.length) throw new Error("Nothing was deleted: it may already be gone.");
  }, successMessage);
}

export const useDeleteWeeklyHours = () => useDeleteRow("class_availability", "Weekly hours deleted");
export const useDeleteTimeOff = () => useDeleteRow("class_time_off", "Time off deleted");
