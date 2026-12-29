import { useMemo, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import {
  billingMonthOf,
  formatDelftTime,
  formatHours,
  formatMonth,
  groupByStudent,
  shiftMonth,
  type StudentBill,
} from "@/components/classes/admin/billing";
import { ChargeControl } from "@/components/classes/admin/ChargeControl";
import { InvoiceDialog } from "@/components/classes/admin/invoices/InvoiceDialog";
import { InvoiceList } from "@/components/classes/admin/invoices/InvoiceList";
import { invoiceNumbersByClass } from "@/components/classes/admin/invoices/invoices";
import { PaymentDetailsSection } from "@/components/classes/admin/invoices/PaymentDetailsSection";
import { useInvoices, usePaymentDetails } from "@/components/classes/admin/invoices/useInvoices";
import { useBillableClasses } from "@/components/classes/admin/useBilling";
import { QueryError } from "@/components/classes/QueryError";
import { useNow } from "@/components/classes/useClasses";

const KIND_TEXT = { completed: "Completed", late_cancellation: "Late cancellation" } as const;

interface StudentBillCardProps {
  bill: StudentBill;
  invoiceNumbers: Map<string, string>;
  /** Missing until the payment details are filled in. */
  onCreateInvoice?: () => void;
}

function StudentBillCard({ bill, invoiceNumbers, onCreateInvoice }: StudentBillCardProps) {
  const headingId = `bill-${bill.studentId}`;
  return (
    <section
      aria-labelledby={headingId}
      className="space-y-4 rounded-[2rem] border border-slate-100 bg-white p-4 shadow-sm md:p-8"
    >
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <h3 id={headingId} className="break-words text-lg font-black text-slate-900">
            {bill.studentName}
          </h3>
          {bill.studentEmail && <p className="break-words text-sm text-slate-700">{bill.studentEmail}</p>}
          <p className="font-bold text-slate-900">
            {`${bill.chargedCount} charged ${bill.chargedCount === 1 ? "class" : "classes"}, ${formatHours(bill.chargedMinutes)}`}
          </p>
        </div>
        {onCreateInvoice && (
          <Button
            variant="navy"
            className="shrink-0"
            aria-label={`Create invoice: ${bill.studentName}`}
            onClick={onCreateInvoice}
          >
            Create invoice
          </Button>
        )}
      </div>
      <ul className="space-y-3">
        {bill.items.map((item) => {
          const invoiceNumber = invoiceNumbers.get(item.id);
          return (
            <li
              key={item.id}
              className={cn(
                "space-y-3 rounded-2xl border p-4 text-sm text-slate-700",
                item.charge_waived ? "border-dashed border-slate-400 bg-slate-50" : "border-slate-200",
              )}
            >
              <div className="space-y-1">
                <h4 className="break-words text-base font-black text-slate-900">{item.topic}</h4>
                <p>{`${formatDelftTime(item.starts_at)}, ${item.duration_minutes} minutes`}</p>
                <p className="font-bold text-slate-900">{KIND_TEXT[item.kind]}</p>
                {item.charge_waived && (
                  <p className="font-bold text-slate-900">No charge (justified reason), not in the total</p>
                )}
                {invoiceNumber && <p className="font-bold text-slate-900">{`On invoice ${invoiceNumber}`}</p>}
              </div>
              {/* The database refuses to change the charge of an invoiced class. */}
              {!invoiceNumber && <ChargeControl classRow={item} />}
            </li>
          );
        })}
      </ul>
    </section>
  );
}

/** Section of the admin area, which provides the page layout. */
const Billing = () => {
  const currentMonth = billingMonthOf(useNow());
  // Null follows the current month.
  const [chosenMonth, setChosenMonth] = useState<string | null>(null);
  const month = chosenMonth ?? currentMonth;
  const isCurrent = month === currentMonth;

  const classes = useBillableClasses(month);
  const invoices = useInvoices(month);
  const paymentDetails = usePaymentDetails();
  const canInvoice = Boolean(paymentDetails.data);
  /** The open invoice form. A null student means that the admin chooses one. */
  const [newInvoice, setNewInvoice] = useState<{ studentId: string | null } | null>(null);

  const bills = useMemo(() => groupByStudent(classes.data ?? []), [classes.data]);
  const invoiceNumbers = useMemo(() => invoiceNumbersByClass(invoices.data ?? []), [invoices.data]);
  // Without the invoices, classes would wrongly look as if they still need one.
  const isLoaded = classes.data !== undefined && invoices.data !== undefined;

  const goTo = (next: string) => setChosenMonth(next === currentMonth ? null : next);

  return (
    <section aria-labelledby="billing-heading" className="space-y-6">
      <div className="space-y-2">
        <h2 id="billing-heading" className="text-2xl font-black tracking-tight text-slate-900">
          Billing
        </h2>
        <p className="text-sm font-medium text-slate-700">
          Completed classes and late cancellations of each month, and the invoices for them. You enter the hourly rate
          when you create an invoice. Months and times are in Delft time.
        </p>
      </div>

      <PaymentDetailsSection />

      <div className="flex flex-wrap items-center gap-3">
        <Button size="icon" variant="outline" aria-label="Previous month" onClick={() => goTo(shiftMonth(month, -1))}>
          <ChevronLeft aria-hidden="true" />
        </Button>
        <p aria-live="polite" className="min-w-40 text-center text-lg font-black text-slate-900">
          {formatMonth(month)}
        </p>
        <Button
          size="icon"
          variant="outline"
          aria-label="Next month"
          disabled={isCurrent}
          onClick={() => goTo(shiftMonth(month, 1))}
        >
          <ChevronRight aria-hidden="true" />
        </Button>
        {!isCurrent && (
          <Button variant="outline" onClick={() => setChosenMonth(null)}>
            Current month
          </Button>
        )}
      </div>
      {isCurrent && (
        <p className="text-sm font-medium text-slate-700">
          This month is not over yet, so more classes can still be added.
        </p>
      )}

      {(classes.isPending || invoices.isPending) && (
        <Skeleton className="h-48 w-full rounded-2xl" role="status" aria-label="Loading billing" />
      )}
      {classes.isError && (
        <QueryError
          message={
            classes.data
              ? "The latest changes could not be loaded, so this list may be out of date."
              : "The classes of this month could not be loaded."
          }
          onRetry={() => void classes.refetch()}
        />
      )}
      {invoices.isError && (
        <QueryError
          message={
            invoices.data
              ? "The latest invoices could not be loaded, so this list may be out of date."
              : "The invoices of this month could not be loaded."
          }
          onRetry={() => void invoices.refetch()}
        />
      )}

      {isLoaded && (
        <>
          {bills.length === 0 && (
            <p className="text-sm font-medium text-slate-700">
              {`No completed classes or late cancellations in ${formatMonth(month)}.`}
            </p>
          )}
          {bills.map((bill) => (
            <StudentBillCard
              key={bill.studentId}
              bill={bill}
              invoiceNumbers={invoiceNumbers}
              onCreateInvoice={canInvoice ? () => setNewInvoice({ studentId: bill.studentId }) : undefined}
            />
          ))}
          {canInvoice && (
            <Button variant="outline" onClick={() => setNewInvoice({ studentId: null })}>
              Create invoice for another student
            </Button>
          )}
          <InvoiceList invoices={invoices.data} month={month} />
        </>
      )}

      {newInvoice && (
        <InvoiceDialog
          month={month}
          isMonthOver={!isCurrent}
          bills={bills}
          invoiceNumbers={invoiceNumbers}
          studentId={newInvoice.studentId}
          onClose={() => setNewInvoice(null)}
        />
      )}
    </section>
  );
};

export default Billing;
