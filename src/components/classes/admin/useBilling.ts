import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { CLASSES_KEY, useClassMutation } from "../useClasses";
import type { BillableClass, BillableRow } from "./billing";
import { withStudentNames } from "./useManageClasses";

const PAGE_SIZE = 1000;

interface Page {
  data: unknown[] | null;
  error: { message: string } | null;
  count: number | null;
}

/** Loads all rows. The server limits each answer, so the total count decides when to stop. */
export async function loadAllRows<TRow>(loadPage: (from: number, to: number) => PromiseLike<Page>) {
  const rows: TRow[] = [];
  for (;;) {
    const { data, error, count } = await loadPage(rows.length, rows.length + PAGE_SIZE - 1);
    if (error) throw new Error(error.message);
    rows.push(...(data as TRow[]));
    if (typeof count === "number" && rows.length >= count) return rows;
    // Better an error than a list with rows missing.
    if (typeof count !== "number" || data.length === 0) throw new Error("Not everything could be loaded.");
  }
}

const loadBillableRows = (month: string) =>
  loadAllRows<BillableRow>((from, to) =>
    supabase
      .from("billable_classes")
      .select("*", { count: "exact" })
      .eq("billing_month", month)
      .order("starts_at")
      .order("id")
      .range(from, to),
  );

/** Completed classes and late cancellations of one month, sorted by start time. */
export function useBillableClasses(month: string) {
  return useQuery({
    queryKey: [CLASSES_KEY, "billing", month],
    retry: 1,
    queryFn: async (): Promise<BillableClass[]> =>
      withStudentNames(await loadBillableRows(month), { required: true }),
  });
}

interface ChargeChange {
  id: string;
  /** Why the class is not charged, or null to charge it again. */
  reason: string | null;
}

export function useSetCharge() {
  return useClassMutation(
    async ({ id, reason }: ChargeChange) => {
      const waive = reason !== null;
      const { data, error } = await supabase
        .from("classes")
        .update({ charge_waived: waive, waive_reason: reason })
        .eq("id", id)
        // Nothing is saved if somebody else already did this.
        .eq("charge_waived", !waive)
        .select("id");
      if (error) throw new Error(error.message);
      if (!data?.length) throw new Error("Nothing was saved: this class was changed in the meantime.");
    },
    ({ reason }) => (reason === null ? "This class will be charged" : "This class will not be charged"),
  );
}
