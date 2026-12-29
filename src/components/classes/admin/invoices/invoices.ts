import { format } from "date-fns";
import type { Database, Tables } from "@/integrations/supabase/types";
import { delftDayOf, type BillableClass } from "../billing";

export type InvoiceLine = Tables<"invoice_lines">;
export type Invoice = Tables<"invoices"> & { invoice_lines: InvoiceLine[] };
export type CreateInvoiceArgs = Database["public"]["Functions"]["create_invoice"]["Args"];

// ---------------------------------------------------------------------------
// Money. Always whole cents, so that the preview equals what the database saves.
// ---------------------------------------------------------------------------

/** Cents of an amount such as "45", "45.5" or "45,50". Null when it is not clear what is meant. */
export function parseEuros(text: string): number | null {
  const match = /^€?\s*(\d{1,6})(?:[.,](\d{1,2}))?$/.exec(text.trim());
  return match ? Number(match[1]) * 100 + Number((match[2] ?? "").padEnd(2, "0")) : null;
}

export const formatEuros = (cents: number) =>
  `€${(cents / 100).toLocaleString("en-GB", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

const toCents = (amount: number) => Math.round(amount * 100);

/** Same rounding as create_invoice: first the hours to two decimals, then the amount, halves up. */
const hundredthsOfHours = (minutes: number) => Math.round((minutes * 100) / 60);
export const classAmount = (minutes: number, rateCents: number) =>
  Math.floor((hundredthsOfHours(minutes) * rateCents + 50) / 100);

// ---------------------------------------------------------------------------
// The invoice form
// ---------------------------------------------------------------------------

export interface FixedLineInput {
  key: number;
  date: string;
  description: string;
  amount: string;
}

export interface InvoiceFormValues {
  number: string;
  studentName: string;
  invoiceDate: string;
  rate: string;
  fixedLines: FixedLineInput[];
}

export interface PreviewLine {
  key: string;
  date: string;
  description: string;
  /** Null for lines with a fixed price. */
  hours: number | null;
  rateCents: number | null;
  /** Null while the rate or amount has not been filled in correctly. */
  amountCents: number | null;
}

/** The lines as create_invoice makes them: classes by time, then the fixed prices. */
export function previewLines(
  classes: BillableClass[],
  { rate, fixedLines }: Pick<InvoiceFormValues, "rate" | "fixedLines">,
): PreviewLine[] {
  const rateCents = parseEuros(rate);
  return [
    ...[...classes]
      .sort((a, b) => new Date(a.starts_at).getTime() - new Date(b.starts_at).getTime())
      .map((row) => ({
        key: row.id,
        date: delftDayOf(new Date(row.starts_at)),
        description: row.kind === "late_cancellation" ? `${row.topic} (late cancellation)` : row.topic,
        hours: hundredthsOfHours(row.duration_minutes) / 100,
        rateCents,
        amountCents: rateCents === null ? null : classAmount(row.duration_minutes, rateCents),
      })),
    ...fixedLines.map((line) => ({
      key: `fixed-${line.key}`,
      date: line.date,
      description: line.description.trim(),
      hours: null,
      rateCents: null,
      amountCents: parseEuros(line.amount),
    })),
  ];
}

/** Null while an amount is missing. */
export const totalOf = (lines: PreviewLine[]) =>
  lines.some((line) => line.amountCents === null)
    ? null
    : lines.reduce((sum, line) => sum + line.amountCents, 0);

const isDay = (text: string) => /^\d{4}-\d{2}-\d{2}$/.test(text);

/** Messages by field. Empty when the invoice can be created. */
export function checkInvoice(values: InvoiceFormValues, classes: BillableClass[]): Record<string, string> {
  const errors: Record<string, string> = {};
  if (!/^INV-\d{4}-\d{3}(-\d{1,4})?$/.test(values.number.trim())) {
    errors.number = "Use a number like INV-2026-012 or INV-2026-012-2.";
  }
  if (!values.studentName.trim()) errors.studentName = "Please enter a name.";
  if (!isDay(values.invoiceDate)) errors.invoiceDate = "Please choose a date.";
  if (classes.length > 0 && !parseEuros(values.rate)) {
    errors.rate = "Enter a rate above zero, for example 45 or 45,50.";
  }
  for (const line of values.fixedLines) {
    if (!isDay(line.date)) errors[`date-${line.key}`] = "Please choose a date.";
    if (!line.description.trim()) errors[`description-${line.key}`] = "Please add a description.";
    if (!parseEuros(line.amount)) {
      errors[`amount-${line.key}`] = "Enter an amount above zero, for example 100 or 99,50.";
    }
  }
  if (classes.length === 0 && values.fixedLines.length === 0) {
    errors.lines = "Choose at least one class or add a fixed-price line.";
  }
  return errors;
}

/** Arguments of create_invoice. The values must have passed checkInvoice. */
export function toInvoiceArgs(
  studentId: string,
  month: string,
  values: InvoiceFormValues,
  classes: BillableClass[],
): CreateInvoiceArgs {
  return {
    _number: values.number.trim(),
    _student_id: studentId,
    _student_name: values.studentName.trim(),
    _billing_month: month,
    _invoice_date: values.invoiceDate,
    // Without classes there is nothing to apply a rate to.
    _hourly_rate: classes.length > 0 ? parseEuros(values.rate) / 100 : null,
    _class_ids: classes.map((row) => row.id),
    _extra_lines: values.fixedLines.map((line) => ({
      line_date: line.date,
      description: line.description.trim(),
      amount: parseEuros(line.amount) / 100,
    })),
  };
}

// ---------------------------------------------------------------------------
// Saved invoices
// ---------------------------------------------------------------------------

/** The invoice number of each invoiced class. Cancelled invoices have let go of their classes. */
export const invoiceNumbersByClass = (invoices: Invoice[]) =>
  new Map(
    invoices.flatMap((invoice) =>
      invoice.voided_at
        ? []
        : invoice.invoice_lines
            .filter((line) => line.class_id !== null)
            .map((line): [string, string] => [line.class_id, invoice.number]),
    ),
  );

/** "2026-12-18" as "18/12/2026". */
export const formatShortDay = (day: string) => day.split("-").reverse().join("/");

/** "2026-12-18" as "December 18, 2026". */
export function formatLongDay(day: string) {
  const [year, month, date] = day.split("-").map(Number);
  return format(new Date(year, month - 1, date), "MMMM d, yyyy");
}

/** Removes spaces and writes groups of four, or gives null when the IBAN can't be right. */
export function formatIban(text: string): string | null {
  const iban = text.replace(/\s/g, "").toUpperCase();
  if (!/^[A-Z]{2}\d{2}[A-Z0-9]{11,30}$/.test(iban)) return null;
  // Standard check digits: they catch almost every typing mistake.
  let remainder = 0;
  for (const character of iban.slice(4) + iban.slice(0, 4)) {
    for (const digit of parseInt(character, 36).toString()) {
      remainder = (remainder * 10 + Number(digit)) % 97;
    }
  }
  return remainder === 1 ? iban.match(/.{1,4}/g).join(" ") : null;
}

// The fonts built into every PDF reader only have these characters.
const PDF_CHARACTERS = /^[\x20-\x7E\xA0-\xFF€‚ƒ„…†‡ˆ‰Š‹ŒŽ‘’“”•–—˜™š›œžŸ]$/;
const LOOKALIKES: Record<string, string> = { ł: "l", Ł: "L", đ: "d", Đ: "D", ı: "i", ħ: "h", Ħ: "H" };

/** Text as the PDF can show it: "ğ" becomes "g", and what has no equivalent becomes "?". */
export const toPdfText = (text: string) =>
  [...text.normalize("NFC").replace(/\s+/g, " ")]
    .map((character) => {
      if (PDF_CHARACTERS.test(character)) return character;
      const plain = LOOKALIKES[character] ?? character.normalize("NFD").replace(/[\u0300-\u036f]/g, "");
      return [...plain].every((part) => PDF_CHARACTERS.test(part)) ? plain : "?";
    })
    .join("");

export const changesInPdf = (text: string) => toPdfText(text) !== text.normalize("NFC").replace(/\s+/g, " ");

export interface InvoiceContent {
  fileName: string;
  number: string;
  isCancelled: boolean;
  contactEmail: string;
  billTo: string;
  date: string;
  /** Date, description, hours, rate and amount. */
  rows: string[][];
  total: string;
  amountDue: string;
  payment: { title: string; lines: string[] };
  footer: string;
}

/** Everything printed on the PDF, from the saved invoice only. */
export function buildInvoiceContent(invoice: Invoice): InvoiceContent {
  const isCancelled = invoice.voided_at !== null;
  const total = formatEuros(toCents(invoice.total));
  return {
    fileName: `${invoice.number}.pdf`,
    number: invoice.number,
    isCancelled,
    contactEmail: toPdfText(invoice.contact_email),
    billTo: toPdfText(invoice.student_name),
    date: formatLongDay(invoice.invoice_date),
    rows: [...invoice.invoice_lines]
      .sort((a, b) => a.position - b.position)
      .map((line) => [
        formatShortDay(line.line_date),
        toPdfText(line.description),
        line.hours === null ? "" : String(line.hours),
        line.hourly_rate === null ? "" : formatEuros(toCents(line.hourly_rate)),
        formatEuros(toCents(line.amount)),
      ]),
    total,
    amountDue: isCancelled ? formatEuros(0) : total,
    payment: isCancelled
      ? { title: "Invoice cancelled", lines: ["This invoice has been cancelled. No payment is due."] }
      : {
          title: "Payment Terms & Instructions",
          lines: [
            "Please submit payment via bank transfer to:",
            `Bank Name: ${toPdfText(invoice.bank_name)}`,
            `Account Name: ${toPdfText(invoice.account_name)}`,
            `IBAN: ${toPdfText(invoice.iban)}`,
          ],
        },
    footer: `Invoice ${invoice.number}${isCancelled ? " (cancelled)" : ""}`,
  };
}
