import { useEffect, useState } from "react";
import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "@/hooks/use-toast";
import { supabase } from "@/integrations/supabase/client";
import type { Database, Tables } from "@/integrations/supabase/types";
import { isWithin24Hours, toBookableWindow, type TimeSpan } from "./classTimes";

export type ClassStatus = "pending" | "confirmed" | "declined" | "cancelled";
export type ClassRow = Omit<Tables<"classes">, "status"> & { status: ClassStatus };

/** Status as shown to students. */
export const STATUS_TEXT: Record<ClassStatus, string> = {
  pending: "Pending: waiting for approval",
  confirmed: "Confirmed",
  declined: "Declined",
  cancelled: "Cancelled",
};

type Functions =Database["public"]["Functions"];
export type RequestClassArgs = Functions["request_class"]["Args"];

/** Prefix of every query about classes, so one invalidation refreshes them all. */
export const CLASSES_KEY = "classes";

export const spanOf = (row: { starts_at: string; ends_at: string }): TimeSpan => ({
  start: new Date(row.starts_at),
  end: new Date(row.ends_at),
});

/** "late" can be cancelled, but is charged in full. "closed" can't be cancelled. */
export type CancellationRule = "free" | "late" | "closed";

/** Same rules as the cancel_class database function, which has the last word. */
export function cancellationRule(row: ClassRow, now: Date): CancellationRule {
  const start = new Date(row.starts_at);
  if (start <= now) return "closed";
  if (row.status === "pending") return "free";
  if (row.status === "confirmed") return isWithin24Hours(start, now) ? "late" : "free";
  return "closed";
}

/** Current time, refreshed every 30 seconds. */
export function useNow() {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 30_000);
    return () => clearInterval(timer);
  }, []);
  return now;
}

/** The student's classes, including those cancelled by the admin but not by the student. */
export function useOwnClasses(userId: string) {
  return useQuery({
    queryKey: [CLASSES_KEY, "own", userId],
    retry: 1,
    queryFn: async () => {
      // Explicit filter: an admin is allowed to read everybody's classes.
      const { data, error } = await supabase
        .from("classes")
        .select("*")
        .eq("student_id", userId)
        .or("status.neq.cancelled,cancelled_by.eq.admin")
        .order("starts_at");
      if (error) throw new Error(error.message);
      return data as ClassRow[];
    },
  });
}

export function useOpenTimes(from: Date, to: Date) {
  const args: Functions["get_open_times"]["Args"] = {
    _from: from.toISOString(),
    _to: to.toISOString(),
  };
  return useQuery({
    queryKey: [CLASSES_KEY, "open", args._from, args._to],
    retry: 1,
    refetchOnWindowFocus: true,
    // The period moves on at midnight: keeps the known times on screen meanwhile.
    placeholderData: keepPreviousData,
    queryFn: async () => {
      const { data, error } = await supabase.rpc("get_open_times", args);
      if (error) throw new Error(error.message);
      return (data as Functions["get_open_times"]["Returns"])
        .map((row) => toBookableWindow(row.starts_at, row.ends_at))
        .filter((span): span is TimeSpan => span !== null);
    },
  });
}

/** The database refused because the student has not accepted the charge yet. */
export class ChargeNotAcceptedError extends Error {
  // Without a type of its own, TypeScript can't tell it from Error in instanceof checks.
  readonly name = "ChargeNotAcceptedError";
}

/** Mutation that reports the outcome in a toast and refreshes all class data. */
export function useClassMutation<TVariables, TData = void>(
  mutationFn: (variables: TVariables) => Promise<TData>,
  successMessage: string | ((variables: TVariables) => string),
) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn,
    onSuccess: (_data: TData, variables: TVariables) => {
      toast({ title: typeof successMessage === "string" ? successMessage : successMessage(variables) });
    },
    onError: (error: Error) => {
      // Not a failure: the dialog asks the student to accept it.
      if (error instanceof ChargeNotAcceptedError) return;
      toast({ variant: "destructive", title: "That did not work", description: error.message });
    },
    onSettled: () => {
      // Also after a failure: it usually means the data on screen is outdated.
      void queryClient.invalidateQueries({ queryKey: [CLASSES_KEY] });
    },
  });
}

export function useRequestClass() {
  return useClassMutation(async (args: RequestClassArgs) => {
    const { error } = await supabase.rpc("request_class", args);
    if (error) throw new Error(error.message);
  }, "Request sent");
}

interface CancelClassVariables {
  classId: string;
  /** Only true after the student has seen that the class is charged in full. */
  acceptCharge: boolean;
}

export function useCancelClass() {
  return useClassMutation(
    async ({ classId, acceptCharge }: CancelClassVariables) => {
      const args: Functions["cancel_class"]["Args"] = {
        _class_id: classId,
        _accept_charge: acceptCharge,
      };
      const { error } = await supabase.rpc("cancel_class", args);
      if (!error) return;
      // The function's errors share one code, so only the text tells them apart.
      if (!acceptCharge && error.message.includes("less than 24 hours")) {
        throw new ChargeNotAcceptedError(error.message);
      }
      throw new Error(error.message);
    },
    ({ acceptCharge }) =>
      acceptCharge ? "Class cancelled. It will be charged in full." : "Class cancelled",
  );
}
