import { useId, useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";
import { DIALOG_CLASS } from "../../dialogClass";
import { QueryError } from "../../QueryError";
import { SELECT_CLASS } from "../../selectClass";
import { delftDayOf, formatMonth, type BillableClass, type StudentBill } from "../billing";
import { Field } from "./Field";
import {
  changesInPdf,
  checkInvoice,
  formatEuros,
  formatShortDay,
  previewLines,
  toInvoiceArgs,
  totalOf,
  type CreateInvoiceArgs,
  type FixedLineInput,
  type PreviewLine,
} from "./invoices";
import { useStudents } from "../useStudents";
import { useCreateInvoice, useDownloadInvoice, useNextInvoiceNumber } from "./useInvoices";

function PreviewTable({ lines }: { lines: PreviewLine[] }) {
  const total = totalOf(lines);
  const cell = "px-3 py-2";
  return (
    <div className="overflow-x-auto rounded-2xl border border-slate-200">
      <table className="w-full text-left text-sm text-slate-900">
        <caption className="sr-only">Invoice preview</caption>
        <thead className="bg-slate-100">
          <tr>
            {["Date", "Description", "Hours", "Rate/Hr", "Amount"].map((heading) => (
              <th key={heading} scope="col" className={cell}>
                {heading}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {lines.map((line) => (
            <tr key={line.key} className="border-t border-slate-200">
              <td className={cell}>{line.date ? formatShortDay(line.date) : "-"}</td>
              <td className={cn(cell, "min-w-32 break-words")}>{line.description || "-"}</td>
              <td className={cell}>{line.hours ?? ""}</td>
              <td className={cell}>
                {line.hours === null ? "" : line.rateCents === null ? "-" : formatEuros(line.rateCents)}
              </td>
              <td className={cell}>{line.amountCents === null ? "-" : formatEuros(line.amountCents)}</td>
            </tr>
          ))}
        </tbody>
        <tfoot>
          <tr className="border-t-2 border-slate-900 font-black">
            <th scope="row" colSpan={4} className={cell}>
              Total
            </th>
            <td className={cell}>{total === null ? "-" : formatEuros(total)}</td>
          </tr>
        </tfoot>
      </table>
    </div>
  );
}

type Step =
  | { name: "form" }
  // Exactly what was reviewed is what gets sent, also if the page refreshes meanwhile.
  | { name: "review"; args: CreateInvoiceArgs; lines: PreviewLine[] }
  | { name: "done"; invoiceId: string; number: string };

interface InvoiceFormProps {
  studentId: string;
  defaultName: string;
  month: string;
  isMonthOver: boolean;
  /** Charged classes that are not on an invoice yet. */
  classes: BillableClass[];
  /** The invoice is being created. Kept by the dialog, which can't close meanwhile. */
  isPending: boolean;
  onPendingChange:(isPending: boolean) => void;
  onClose: () => void;
}

function InvoiceForm({
  studentId,
  defaultName,
  month,
  isMonthOver,
  classes,
  isPending,
  onPendingChange,
  onClose,
}: InvoiceFormProps) {
  const nextNumber = useNextInvoiceNumber(month);
  const createInvoice = useCreateInvoice();
  const download = useDownloadInvoice();
  const today = delftDayOf(new Date());

  // Null follows the suggested number.
  const [editedNumber, setEditedNumber] = useState<string | null>(null);
  const [studentName, setStudentName] = useState(defaultName);
  const [invoiceDate, setInvoiceDate] = useState(today);
  const [rate, setRate] = useState("");
  const [untickedIds, setUntickedIds] = useState<string[]>([]);
  const [fixedLines, setFixedLines] = useState<FixedLineInput[]>([]);
  const [nextKey, setNextKey] = useState(1);
  const [submitted, setSubmitted] = useState(false);
  const [step, setStep] = useState<Step>({ name: "form" });

  const values = { number: editedNumber ?? nextNumber.data ?? "", studentName, invoiceDate, rate, fixedLines };
  const chosen = classes.filter((row) => !untickedIds.includes(row.id));
  const lines = previewLines(chosen, values);
  const allErrors = checkInvoice(values, chosen);
  const errors: Record<string, string> = submitted ? allErrors : {};
  const printsDifferently = [studentName, ...lines.map((line) => line.description)].some(changesInPdf);

  const updateLine = (key: number, change: Partial<FixedLineInput>) =>
    setFixedLines((current) => current.map((line) => (line.key === key ? { ...line, ...change } : line)));

  const handleReview = (event: FormEvent) => {
    event.preventDefault();
    setSubmitted(true);
    if (Object.keys(allErrors).length > 0) return;
    setStep({ name: "review", args: toInvoiceArgs(studentId, month, values, chosen), lines });
  };

  const handleCreate = (args: CreateInvoiceArgs) => {
    if (isPending) return;
    onPendingChange(true);
    createInvoice.mutate(args, {
      onSuccess: (invoiceId) => setStep({ name: "done", invoiceId, number: args._number }),
      onSettled: () => onPendingChange(false),
    });
  };

  if (step.name === "done") {
    return (
      <div className="space-y-4">
        <p role="status" className="font-bold text-slate-900">{`Invoice ${step.number} has been created.`}</p>
        <div className="flex flex-wrap gap-2">
          <Button
            variant="navy"
            autoFocus
            disabled={download.isPending}
            onClick={() => download.mutate(step.invoiceId)}
          >
            {download.isPending ? "Making the PDF..." : "Download PDF"}
          </Button>
          <Button variant="outline" onClick={onClose}>
            Done
          </Button>
        </div>
      </div>
    );
  }

  if (step.name === "review") {
    return (
      <div className="min-w-0 space-y-4">
        <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-1 rounded-2xl bg-slate-100 p-4 text-sm text-slate-900">
          <dt className="font-bold">Number</dt>
          <dd>{step.args._number}</dd>
          <dt className="font-bold">Bill to</dt>
          <dd className="break-words">{step.args._student_name}</dd>
          <dt className="font-bold">Invoice date</dt>
          <dd>{formatShortDay(step.args._invoice_date)}</dd>
        </dl>
        <PreviewTable lines={step.lines} />
        <p className="text-sm font-bold text-slate-900">
          Create this invoice? You can't change it afterwards, only cancel it.
        </p>
        {createInvoice.error && (
          <p role="alert" className="text-sm font-medium text-red-700">
            {createInvoice.error.message}
          </p>
        )}
        <div className="flex flex-wrap gap-2">
          <Button
            variant="outline"
            autoFocus
            disabled={isPending}
            onClick={() => {
              createInvoice.reset();
              setStep({ name: "form" });
            }}
          >
            Back
          </Button>
          <Button variant="navy" disabled={isPending} onClick={() => handleCreate(step.args)}>
            {isPending ? "Creating..." : "Create invoice"}
          </Button>
        </div>
      </div>
    );
  }

  return (
    <form onSubmit={handleReview} noValidate className="min-w-0 space-y-6">
      {!isMonthOver && (
        <p className="rounded-2xl bg-orange-50 p-3 text-sm font-medium text-orange-900">
          This month is not over yet. Classes that are added later will need another invoice.
        </p>
      )}

      <div className="grid gap-4 sm:grid-cols-2">
        <Field
          label="Bill to"
          value={studentName}
          maxLength={200}
          error={errors.studentName}
          onChange={(event) => setStudentName(event.target.value)}
        />
        <Field
          label="Invoice number"
          value={values.number}
          placeholder={nextNumber.isPending ? "Loading..." : undefined}
          error={
            errors.number ??
            (nextNumber.isError && editedNumber === null
              ? "The next number could not be loaded. Please enter it yourself."
              : undefined)
          }
          onChange={(event) => setEditedNumber(event.target.value)}
        />
        <Field
          label="Invoice date"
          type="date"
          value={invoiceDate}
          error={errors.invoiceDate}
          onChange={(event) => setInvoiceDate(event.target.value)}
        />
        {chosen.length > 0 && (
          <Field
            label="Hourly rate (€)"
            inputMode="decimal"
            autoComplete="off"
            value={rate}
            error={errors.rate}
            onChange={(event) => setRate(event.target.value)}
          />
        )}
      </div>

      <fieldset className="min-w-0 space-y-2">
        <legend className="mb-2 text-sm font-bold text-slate-900">Classes</legend>
        {classes.length === 0 && (
          <p className="text-sm text-slate-700">No classes to invoice for this student in this month.</p>
        )}
        {classes.map((row) => (
          <label key={row.id} className="flex items-start gap-3 text-sm text-slate-900">
            <input
              type="checkbox"
              className="mt-0.5 h-4 w-4 shrink-0"
              checked={!untickedIds.includes(row.id)}
              onChange={(event) =>
                setUntickedIds((current) =>
                  event.target.checked ? current.filter((id) => id !== row.id) : [...current, row.id],
                )
              }
            />
            <span className="min-w-0 break-words">
              {`${row.topic}, ${formatShortDay(delftDayOf(new Date(row.starts_at)))}, ${row.duration_minutes} minutes`}
              {row.kind === "late_cancellation" && " (late cancellation)"}
            </span>
          </label>
        ))}
      </fieldset>

      <fieldset className="min-w-0 space-y-4">
        <legend className="mb-2 text-sm font-bold text-slate-900">Fixed-price lines (optional)</legend>
        {fixedLines.map((line, index) => (
          <div
            key={line.key}
            role="group"
            aria-label={`Fixed-price line ${index + 1}`}
            className="grid gap-3 rounded-2xl bg-slate-100 p-4 sm:grid-cols-2"
          >
            <Field
              label="Description"
              value={line.description}
              maxLength={200}
              placeholder="For example: question bank"
              error={errors[`description-${line.key}`]}
              onChange={(event) => updateLine(line.key, { description: event.target.value })}
            />
            <Field
              label="Amount (€)"
              inputMode="decimal"
              autoComplete="off"
              value={line.amount}
              error={errors[`amount-${line.key}`]}
              onChange={(event) => updateLine(line.key, { amount: event.target.value })}
            />
            <Field
              label="Date"
              type="date"
              value={line.date}
              error={errors[`date-${line.key}`]}
              onChange={(event) => updateLine(line.key, { date: event.target.value })}
            />
            <Button
              type="button"
              variant="outline"
              className="self-end"
              onClick={() => setFixedLines((current) => current.filter(({ key }) => key !== line.key))}
            >
              Remove line
            </Button>
          </div>
        ))}
        <Button
          type="button"
          variant="outline"
          onClick={() => {
            setFixedLines((current) => [...current, { key: nextKey, date: today, description: "", amount: "" }]);
            setNextKey(nextKey + 1);
          }}
        >
          Add a fixed-price line
        </Button>
      </fieldset>

      {lines.length > 0 && <PreviewTable lines={lines} />}
      {printsDifferently && (
        <p className="text-sm font-medium text-orange-900">
          The PDF can't show some letters in the name or a description. It uses the closest letter, or a question mark.
        </p>
      )}
      <div role="alert">
        {errors.lines && <p className="text-sm font-medium text-red-700">{errors.lines}</p>}
        {!errors.lines && Object.keys(errors).length > 0 && (
          <p className="text-sm font-medium text-red-700">Please check the marked fields.</p>
        )}
      </div>
      <Button type="submit" variant="navy" className="w-full">
        Review invoice
      </Button>
    </form>
  );
}

interface InvoiceDialogProps {
  month: string;
  isMonthOver: boolean;
  bills: StudentBill[];
  /** Invoice number by class id. */
  invoiceNumbers: Map<string, string>;
  /** Null lets the admin choose any student. */
  studentId: string | null;
  onClose: () => void;
}

/** Render this only while it is open, so that every invoice starts empty. */
export function InvoiceDialog({
  month,
  isMonthOver,
  bills,
  invoiceNumbers,
  studentId,
  onClose,
}: InvoiceDialogProps) {
  const selectId = useId();
  const students = useStudents({ enabled: studentId === null });
  const allStudents = students.data?.students;
  const [chosenId, setChosenId] = useState(studentId ?? "");
  const [isPending, setIsPending] = useState(false);
  const [opener] = useState(() => document.activeElement);

  const bill = bills.find((item) => item.studentId === chosenId);
  const student = allStudents?.find(({ id }) => id === chosenId);
  const name = bill?.studentName ?? student?.name;

  return (
    // While an invoice is being created, the answer decides what happens next.
    <Dialog open onOpenChange={(open) => !open && !isPending && onClose()}>
      <DialogContent
        className={cn(DIALOG_CLASS, "max-w-3xl")}
        onInteractOutside={(event) => event.preventDefault()}
        onCloseAutoFocus={(event) => {
          event.preventDefault();
          if (opener instanceof HTMLElement) opener.focus();
        }}
      >
        <DialogHeader className="pr-6 text-left">
          <DialogTitle className="text-xl font-black">New invoice</DialogTitle>
          <DialogDescription className="text-slate-700">
            {name ? `${name}, ${formatMonth(month)}` : formatMonth(month)}
          </DialogDescription>
        </DialogHeader>

        {studentId === null && (
          <div className="space-y-2">
            <Label htmlFor={selectId}>Student</Label>
            <select
              id={selectId}
              className={SELECT_CLASS}
              value={chosenId}
              disabled={isPending || !allStudents}
              onChange={(event) => setChosenId(event.target.value)}
            >
              <option value="">{students.isPending ? "Loading..." : "Choose a student"}</option>
              {allStudents?.map(({ id, name, email }) => (
                <option key={id} value={id}>
                  {name === email ? email : `${name} (${email})`}
                </option>
              ))}
            </select>
            {students.isError && (
              <QueryError message="The students could not be loaded." onRetry={() => void students.refetch()} />
            )}
          </div>
        )}

        {name && (
          <InvoiceForm
            key={chosenId}
            studentId={chosenId}
            defaultName={bill?.accountName ?? student.accountName}
            month={month}
            isMonthOver={isMonthOver}
            classes={(bill?.items ?? []).filter((row) => !row.charge_waived && !invoiceNumbers.has(row.id))}
            isPending={isPending}
            onPendingChange={setIsPending}
            onClose={onClose}
          />
        )}
      </DialogContent>
    </Dialog>
  );
}
