import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { QueryError } from "../../QueryError";
import { Field } from "./Field";
import { formatIban } from "./invoices";
import { usePaymentDetails, useSavePaymentDetails, type PaymentDetails } from "./useInvoices";

const EMPTY: PaymentDetails = { bank_name: "", account_name: "", iban: "", contact_email: "" };

function PaymentDetailsForm({ saved, onDone }: { saved: PaymentDetails | null; onDone: () => void }) {
  const save = useSavePaymentDetails();
  const [values, setValues] = useState(saved ?? EMPTY);
  const [submitted, setSubmitted] = useState(false);

  const iban = formatIban(values.iban);
  const errors: Partial<PaymentDetails> = {
    bank_name: values.bank_name.trim() ? undefined : "Please enter the bank name.",
    account_name: values.account_name.trim() ? undefined : "Please enter the account name.",
    iban: iban ? undefined : "This IBAN is not correct. Please check it for typing mistakes.",
    contact_email: /^\S+@\S+\.\S+$/.test(values.contact_email.trim()) ? undefined : "Please enter an email address.",
  };

  const fieldProps = (name: keyof PaymentDetails) => ({
    value: values[name],
    error: submitted ? errors[name] : undefined,
    autoComplete: "off",
    onChange: (event: { target: { value: string } }) =>
      setValues((current) => ({ ...current, [name]: event.target.value })),
  });

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    setSubmitted(true);
    if (save.isPending || Object.values(errors).some(Boolean)) return;
    save.mutate(
      {
        bank_name: values.bank_name.trim(),
        account_name: values.account_name.trim(),
        iban,
        contact_email: values.contact_email.trim(),
      },
      { onSuccess: onDone },
    );
  };

  return (
    <form onSubmit={handleSubmit} noValidate className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Bank name" maxLength={100} {...fieldProps("bank_name")} />
        <Field label="Account name" maxLength={100} {...fieldProps("account_name")} />
        <Field label="IBAN" maxLength={42} {...fieldProps("iban")} />
        <Field label="Contact email" type="email" maxLength={200} {...fieldProps("contact_email")} />
      </div>
      <div className="flex flex-wrap gap-2">
        <Button type="submit" variant="navy" disabled={save.isPending}>
          {save.isPending ? "Saving..." : "Save payment details"}
        </Button>
        {saved && (
          <Button type="button" variant="outline" disabled={save.isPending} onClick={onDone}>
            Back
          </Button>
        )}
      </div>
    </form>
  );
}

/** The bank details printed on invoices. They are only kept in the database. */
export function PaymentDetailsSection() {
  const details = usePaymentDetails();
  const [editing, setEditing] = useState(false);

  if (details.isPending) return <p className="text-sm font-medium text-slate-700">Loading payment details...</p>;
  if (details.data === undefined) {
    return (
      <QueryError message="The payment details could not be loaded." onRetry={() => void details.refetch()} />
    );
  }

  const showForm = editing || details.data === null;
  return (
    <section
      aria-labelledby="payment-details-heading"
      className="space-y-4 rounded-[2rem] border border-slate-100 bg-white p-4 shadow-sm md:p-8"
    >
      <h3 id="payment-details-heading" className="text-lg font-black text-slate-900">
        Payment details
      </h3>
      <p className="text-sm font-medium text-slate-700">
        {details.data === null
          ? "Fill in your payment details before you create the first invoice. They are printed on every invoice."
          : "Your payment details are saved. Changes only appear on new invoices."}
      </p>
      {showForm ? (
        <PaymentDetailsForm saved={details.data} onDone={() => setEditing(false)} />
      ) : (
        <Button variant="outline" onClick={() => setEditing(true)}>
          Change payment details
        </Button>
      )}
    </section>
  );
}
