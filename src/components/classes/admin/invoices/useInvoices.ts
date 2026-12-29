import { useMutation, useQuery } from "@tanstack/react-query";
import { toast } from "@/hooks/use-toast";
import { supabase } from "@/integrations/supabase/client";
import type { Tables } from "@/integrations/supabase/types";
import { CLASSES_KEY, useClassMutation } from "../../useClasses";
import { loadAllRows } from "../useBilling";
import { buildInvoiceContent, type CreateInvoiceArgs, type Invoice } from "./invoices";

export type PaymentDetails = Pick<
  Tables<"invoice_settings">,
  "bank_name" | "account_name" | "iban" | "contact_email"
>;

const WITH_LINES = "*, invoice_lines(*)";

/** The details printed on new invoices, or null when they have not been filled in yet. */
export function usePaymentDetails() {
  return useQuery({
    queryKey: [CLASSES_KEY, "payment-details"],
    retry: 1,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("invoice_settings")
        .select("bank_name, account_name, iban, contact_email")
        .maybeSingle();
      if (error) throw new Error(error.message);
      return data as PaymentDetails | null;
    },
  });
}

export function useSavePaymentDetails() {
  return useClassMutation(async (details: PaymentDetails) => {
    const { data, error } = await supabase
      .from("invoice_settings")
      .upsert({ id: true, ...details })
      .select("id");
    if (error) throw new Error(error.message);
    if (!data?.length) throw new Error("Nothing was saved. Please try again.");
  }, "Payment details saved");
}

/** All invoices of a month with their lines, including cancelled ones. */
export function useInvoices(month: string) {
  return useQuery({
    queryKey: [CLASSES_KEY, "invoices", month],
    retry: 1,
    queryFn: () =>
      loadAllRows<Invoice>((from, to) =>
        supabase
          .from("invoices")
          .select(WITH_LINES, { count: "exact" })
          .eq("billing_month", month)
          .order("created_at")
          .order("id")
          .range(from, to),
      ),
  });
}

export function useNextInvoiceNumber(month: string) {
  return useQuery({
    queryKey: [CLASSES_KEY, "next-invoice-number", month],
    retry: 1,
    // An old number may be used by now.
    gcTime: 0,
    queryFn: async () => {
      const { data, error } = await supabase.rpc("next_invoice_number", { _billing_month: month });
      if (error) throw new Error(error.message);
      return data as string;
    },
  });
}

/** Creates the invoice and gives its id. */
export function useCreateInvoice() {
  return useClassMutation(
    async (args: CreateInvoiceArgs) => {
      const { data, error } = await supabase.rpc("create_invoice", args);
      if (error) throw new Error(error.message);
      return data as string;
    },
    ({ _number }) => `Invoice ${_number} created`,
  );
}

export function useVoidInvoice() {
  return useClassMutation(async (invoiceId: string) => {
    const { error } = await supabase.rpc("void_invoice", { _invoice_id: invoiceId });
    if (error) throw new Error(error.message);
  }, "Invoice cancelled");
}

/** Makes the PDF from the invoice as it is saved at this moment. */
export function useDownloadInvoice() {
  return useMutation({
    mutationFn: async (invoiceId: string) => {
      const { data, error } = await supabase
        .from("invoices")
        .select(WITH_LINES)
        .eq("id", invoiceId)
        .single();
      if (error) throw new Error(error.message);
      const { downloadInvoicePdf } = await import("./invoicePdf");
      await downloadInvoicePdf(buildInvoiceContent(data as unknown as Invoice));
    },
    onError: (error: Error) => {
      toast({ variant: "destructive", title: "The PDF could not be made", description: error.message });
    },
  });
}
