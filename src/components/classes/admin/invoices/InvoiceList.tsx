import { useState } from "react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { formatMonth } from "../billing";
import { formatEuros, formatShortDay, type Invoice } from "./invoices";
import { useDownloadInvoice, useVoidInvoice } from "./useInvoices";

function InvoiceItem({ invoice }: { invoice: Invoice }) {
  const download = useDownloadInvoice();
  const voidInvoice = useVoidInvoice();
  const [confirming, setConfirming] = useState(false);
  const isCancelled = invoice.voided_at !== null;

  return (
    <li
      className={cn(
        "space-y-3 rounded-2xl border p-4 text-sm text-slate-700",
        isCancelled ? "border-dashed border-slate-400 bg-slate-50" : "border-slate-200",
      )}
    >
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0 space-y-1">
          <h4 className="text-base font-black text-slate-900">{invoice.number}</h4>
          {isCancelled && <p className="font-bold text-red-700">Cancelled</p>}
          <p className="break-words font-bold text-slate-900">{invoice.student_name}</p>
          <p>{formatShortDay(invoice.invoice_date)}</p>
          <p className="font-bold text-slate-900">{formatEuros(Math.round(invoice.total * 100))}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button
            size="sm"
            variant="navy"
            aria-label={`Download PDF: ${invoice.number}`}
            disabled={download.isPending}
            onClick={() => download.mutate(invoice.id)}
          >
            {download.isPending ? "Making the PDF..." : "Download PDF"}
          </Button>
          {!isCancelled && !confirming && (
            <Button
              size="sm"
              variant="outline"
              aria-label={`Cancel invoice: ${invoice.number}`}
              onClick={() => setConfirming(true)}
            >
              Cancel invoice
            </Button>
          )}
        </div>
      </div>
      {!isCancelled && confirming && (
        <div className="space-y-3 rounded-2xl bg-slate-100 p-4">
          <p className="font-bold text-slate-900">
            {`Cancel invoice ${invoice.number}? You can't undo this. The number stays used, and its classes can be invoiced again. If you already sent it, tell the student.`}
          </p>
          <div className="flex flex-wrap gap-2">
            <Button size="sm" variant="navy" autoFocus onClick={() => setConfirming(false)}>
              Keep invoice
            </Button>
            <Button
              size="sm"
              variant="destructive"
              disabled={voidInvoice.isPending}
              onClick={() => voidInvoice.mutate(invoice.id, { onSuccess: () => setConfirming(false) })}
            >
              {voidInvoice.isPending ? "Cancelling..." : "Yes, cancel invoice"}
            </Button>
          </div>
        </div>
      )}
    </li>
  );
}

/** The invoices of one month, including cancelled ones. */
export function InvoiceList({ invoices, month }: { invoices: Invoice[]; month: string }) {
  return (
    <section
      aria-labelledby="invoices-heading"
      className="space-y-4 rounded-[2rem] border border-slate-100 bg-white p-4 shadow-sm md:p-8"
    >
      <h3 id="invoices-heading" className="text-lg font-black text-slate-900">
        Invoices
      </h3>
      {invoices.length === 0 ? (
        <p className="text-sm font-medium text-slate-700">{`No invoices for ${formatMonth(month)} yet.`}</p>
      ) : (
        <ul className="space-y-3">
          {invoices.map((invoice) => (
            <InvoiceItem key={invoice.id} invoice={invoice} />
          ))}
        </ul>
      )}
    </section>
  );
}
