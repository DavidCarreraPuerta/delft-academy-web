import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { billingMonthOf, delftDayOf, type BillableClass } from "@/components/classes/admin/billing";
import {
  buildInvoiceContent,
  checkInvoice,
  classAmount,
  formatEuros,
  formatIban,
  invoiceNumbersByClass,
  parseEuros,
  previewLines,
  toPdfText,
  totalOf,
  type Invoice,
} from "@/components/classes/admin/invoices/invoices";
import Billing from "@/pages/Billing";
import { fakeQuery, renderWithQueries } from "./classTestUtils";

const mocks = vi.hoisted(() => ({ from: vi.fn(), rpc: vi.fn(), toast: vi.fn(), downloadPdf: vi.fn() }));

vi.mock("@/integrations/supabase/client", () => ({ supabase: { from: mocks.from, rpc: mocks.rpc } }));
vi.mock("@/hooks/use-toast", () => ({ toast: mocks.toast }));
// jspdf and canvas need browser features that jsdom does not have.
vi.mock("@/components/classes/admin/invoices/invoicePdf", () => ({ downloadInvoicePdf: mocks.downloadPdf }));

// Made up. The IBAN is the usual example from documentation.
const FAKE_IBAN = "GB82 WEST 1234 5698 7654 32";
const DETAILS = {
  bank_name: "Example Bank",
  account_name: "Example Account",
  iban: FAKE_IBAN,
  contact_email: "invoices@example.com",
};

const NOW = new Date();
const MONTH = billingMonthOf(NOW);
const TODAY = delftDayOf(NOW);

const makeItem = (overrides: Partial<BillableClass> = {}): BillableClass => ({
  id: "class-1",
  student_id: "user-1",
  topic: "Calculus",
  starts_at: "2026-12-10T15:30:00Z",
  ends_at: "2026-12-10T17:00:00Z",
  duration_minutes: 90,
  kind: "completed",
  charge_waived: false,
  waive_reason: null,
  billing_month: "2026-12-01",
  studentName: "Test Student",
  accountName: "Test Student",
  studentEmail: "student@example.com",
  ...overrides,
});

const makeLine = (overrides: Partial<Invoice["invoice_lines"][number]> = {}) => ({
  id: "line-1",
  invoice_id: "invoice-1",
  position: 1,
  class_id: "class-1",
  line_date: "2026-12-10",
  description: "Calculus",
  hours: 1.5,
  hourly_rate: 45.5,
  amount: 68.25,
  ...overrides,
});

const makeInvoice = (overrides: Partial<Invoice> = {}): Invoice => ({
  id: "invoice-1",
  number: "INV-2026-012",
  student_id: "user-1",
  student_name: "Test Student",
  billing_month: "2026-12-01",
  invoice_date: "2026-12-18",
  total: 68.25,
  currency: "EUR",
  ...DETAILS,
  created_at: "2026-12-18T10:00:00Z",
  voided_at: null,
  invoice_lines: [makeLine()],
  ...overrides,
});

describe("money", () => {
  it.each([
    ["45", 4500],
    ["45.5", 4550],
    ["45,50", 4550],
    [" €100 ", 10000],
    ["0,05", 5],
  ])("reads %j", (text, cents) => {
    expect(parseEuros(text)).toBe(cents);
  });

  it.each(["", "abc", "-5", "1.000", "1.000,50", "45,555", "4 5", "1e3"])("does not guess what %j means", (text) => {
    expect(parseEuros(text)).toBeNull();
  });

  it.each([
    [60, 4500, 4500],
    [90, 4555, 6833], // 68.325 is rounded up, as in the database
    [75, 4550, 5688], // 56.875
    [50, 6000, 4980], // 0.83 hours: the hours are rounded first
  ])("charges %i minutes at %i cents as %i cents", (minutes, rate, expected) => {
    expect(classAmount(minutes, rate)).toBe(expected);
  });

  it("writes euros with two decimals", () => {
    expect([0, 5, 10000, 123450].map(formatEuros)).toEqual(["€0.00", "€0.05", "€100.00", "€1,234.50"]);
  });
});

describe("the IBAN", () => {
  it("is written in groups of four", () => {
    expect(formatIban(" gb82west12345698765432 ")).toBe(FAKE_IBAN);
  });

  it.each(["", "GB82", "GB82 WEST 1234 5698 7654 33", "1234 5678 9012 3456"])("refuses %j", (text) => {
    expect(formatIban(text)).toBeNull();
  });
});

describe("the lines of a new invoice", () => {
  const fixed = { key: 1, date: "2026-12-18", description: " Question bank ", amount: "100" };

  it("puts classes in order of time, then the fixed prices", () => {
    const lines = previewLines(
      [
        makeItem({ id: "b", topic: "Physics", starts_at: "2026-12-31T22:30:00Z", kind: "late_cancellation" }),
        makeItem({ id: "a" }),
      ],
      { rate: "45,50", fixedLines: [fixed] },
    );

    expect(lines.map(({ key: _key, ...line }) => line)).toEqual([
      { date: "2026-12-10", description: "Calculus", hours: 1.5, rateCents: 4550, amountCents: 6825 },
      {
        date: "2026-12-31",
        description: "Physics (late cancellation)",
        hours: 1.5,
        rateCents: 4550,
        amountCents: 6825,
      },
      { date: "2026-12-18", description: "Question bank", hours: null, rateCents: null, amountCents: 10000 },
    ]);
    expect(totalOf(lines)).toBe(23650);
  });

  it("has no total while a rate is missing", () => {
    expect(totalOf(previewLines([makeItem()], { rate: "", fixedLines: [fixed] }))).toBeNull();
  });

  it("names every field that is not right", () => {
    const errors = checkInvoice(
      {
        number: "2026-12",
        studentName: " ",
        invoiceDate: "",
        rate: "0",
        fixedLines: [{ key: 7, date: "", description: "", amount: "x" }],
      },
      [makeItem()],
    );

    expect(Object.keys(errors).sort()).toEqual(
      ["amount-7", "date-7", "description-7", "invoiceDate", "number", "rate", "studentName"].sort(),
    );
  });

  it.each(["INV-2026-012", "INV-2026-012-2"])("accepts the number %s, and no rate without classes", (number) => {
    const values = { number, studentName: "Test", invoiceDate: "2026-12-18", rate: "", fixedLines: [fixed] };

    expect(checkInvoice(values, [])).toEqual({});
    expect(checkInvoice({ ...values, fixedLines: [] }, [])).toHaveProperty("lines");
  });
});

describe("the content of the PDF", () => {
  it("comes from the saved invoice, with the lines in their saved order", () => {
    const content = buildInvoiceContent(
      makeInvoice({
        total: 1168.25,
        invoice_lines: [
          makeLine({
            position: 2,
            class_id: null,
            line_date: "2026-12-18",
            description: "Question bank",
            hours: null,
            hourly_rate: null,
            amount: 1100,
          }),
          makeLine(),
        ],
      }),
    );

    expect(content).toEqual({
      fileName: "INV-2026-012.pdf",
      number: "INV-2026-012",
      isCancelled: false,
      contactEmail: "invoices@example.com",
      billTo: "Test Student",
      date: "December 18, 2026",
      rows: [
        ["10/12/2026", "Calculus", "1.5", "€45.50", "€68.25"],
        ["18/12/2026", "Question bank", "", "", "€1,100.00"],
      ],
      total: "€1,168.25",
      amountDue: "€1,168.25",
      payment: {
        title: "Payment Terms & Instructions",
        lines: [
          "Please submit payment via bank transfer to:",
          "Bank Name: Example Bank",
          "Account Name: Example Account",
          `IBAN: ${FAKE_IBAN}`,
        ],
      },
      footer: "Invoice INV-2026-012",
    });
  });

  it("marks a cancelled invoice and does not ask for payment", () => {
    const content = buildInvoiceContent(makeInvoice({ voided_at: "2026-12-19T10:00:00Z" }));

    expect(content.isCancelled).toBe(true);
    expect(content.total).toBe("€68.25");
    expect(content.amountDue).toBe("€0.00");
    expect(content.footer).toBe("Invoice INV-2026-012 (cancelled)");
    expect(content.payment.lines).toEqual(["This invoice has been cancelled. No payment is due."]);
  });

  it("replaces only the letters that the PDF fonts don't have", () => {
    expect(toPdfText("José Müller, €5")).toBe("José Müller, €5");
    expect(toPdfText("Doğa Łuczak\n李")).toBe("Doga Luczak ?");
  });
});

it("knows which classes are invoiced, leaving out cancelled invoices and fixed prices", () => {
  const numbers = invoiceNumbersByClass([
    makeInvoice({ invoice_lines: [makeLine(), makeLine({ class_id: null })] }),
    makeInvoice({ number: "INV-2026-012-2", voided_at: "2026-12-19T10:00:00Z", invoice_lines: [makeLine({ class_id: "x" })] }),
  ]);

  expect([...numbers]).toEqual([["class-1", "INV-2026-012"]]);
});

describe("invoices on the billing page", () => {
  let tables: Record<string, ReturnType<typeof fakeQuery>>;
  let createResult: { data: string | null; error: { message: string } | null };

  const listOf = (rows: unknown[]) => fakeQuery({ data: rows, error: null, count: rows.length });
  const click = (name: string) => fireEvent.click(screen.getByRole("button", { name }));
  const type = (label: string, value: string) =>
    fireEvent.change(screen.getByLabelText(label), { target: { value } });
  const createCalls = () => mocks.rpc.mock.calls.filter(([name]) => name === "create_invoice");

  beforeEach(() => {
    vi.resetAllMocks();
    tables = {
      billable_classes: listOf([
        makeItem({ id: "a" }),
        makeItem({ id: "b", topic: "Physics", duration_minutes: 60 }),
        makeItem({ id: "waived", topic: "Algebra", charge_waived: true, waive_reason: "Illness" }),
      ]),
      profiles: listOf([
        { user_id: "user-1", first_name: "Test", last_name: "Student", email: "student@example.com" },
        { user_id: "user-2", first_name: "Another", last_name: "Student", email: "another@example.com" },
      ]),
      student_names: listOf([]),
      invoices: listOf([]),
      invoice_settings: fakeQuery({ data: DETAILS, error: null }),
    };
    mocks.from.mockImplementation((table: string) => tables[table]);
    createResult = { data: "invoice-new", error: null };
    mocks.rpc.mockImplementation((name: string) => {
      if (name === "next_invoice_number") return Promise.resolve({ data: "INV-2026-012", error: null });
      return Promise.resolve(name === "create_invoice" ? createResult : { data: null, error: null });
    });
  });

  const openForm = async () => {
    renderWithQueries(<Billing />);
    fireEvent.click(await screen.findByRole("button", { name: "Create invoice: Test Student" }));
    await waitFor(() =>
      expect(screen.getByLabelText<HTMLInputElement>("Invoice number").value).toBe("INV-2026-012"),
    );
  };

  it("sends exactly the chosen classes, rate and fixed prices, once, after a review", async () => {
    await openForm();
    expect(screen.getByLabelText<HTMLInputElement>("Hourly rate (€)").value).toBe("");
    expect(screen.getAllByRole("checkbox")).toHaveLength(2); // not the waived class
    fireEvent.click(screen.getByRole("checkbox", { name: /Physics/ }));
    type("Hourly rate (€)", "45,50");
    type("Bill to", " Student Test ");
    click("Add a fixed-price line");
    type("Description", "Question bank");
    type("Amount (€)", "100");

    click("Review invoice");

    expect(screen.getByText("€168.25")).toBeTruthy(); // the total
    expect(createCalls()).toHaveLength(0);

    const create = screen.getByRole("button", { name: "Create invoice" });
    fireEvent.click(create);
    fireEvent.click(create);

    expect(await screen.findByText("Invoice INV-2026-012 has been created.")).toBeTruthy();
    expect(createCalls()).toEqual([
      [
        "create_invoice",
        {
          _number: "INV-2026-012",
          _student_id: "user-1",
          _student_name: "Student Test",
          _billing_month: MONTH,
          _invoice_date: TODAY,
          _hourly_rate: 45.5,
          _class_ids: ["a"],
          _extra_lines: [{ line_date: TODAY, description: "Question bank", amount: 100 }],
        },
      ],
    ]);
  });

  it("makes the PDF from the saved invoice, not from the form", async () => {
    await openForm();
    type("Hourly rate (€)", "45");
    click("Review invoice");
    click("Create invoice");
    await screen.findByText(/has been created/);
    tables.invoices = fakeQuery({ data: makeInvoice({ student_name: "Saved Name" }), error: null });

    click("Download PDF");

    await waitFor(() => expect(mocks.downloadPdf).toHaveBeenCalledTimes(1));
    expect(tables.invoices.eq).toHaveBeenCalledWith("id", "invoice-new");
    expect(mocks.downloadPdf).toHaveBeenCalledWith(expect.objectContaining({ billTo: "Saved Name" }));
  });

  it("does not continue without a rate, and warns that the month is not over", async () => {
    await openForm();
    expect(screen.getByText(/This month is not over yet. Classes that are added later/)).toBeTruthy();

    click("Review invoice");

    expect(screen.getByText(/Enter a rate above zero/)).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Create invoice" })).toBeNull();
  });

  it("shows the database error for a used number and lets the number be changed", async () => {
    const message = "That invoice number is already used, or a class is already on another invoice.";
    createResult = { data: null, error: { message } };
    await openForm();
    type("Hourly rate (€)", "45");
    click("Review invoice");
    click("Create invoice");

    expect((await screen.findByRole("alert")).textContent).toBe(message);
    const back = screen.getByRole<HTMLButtonElement>("button", { name: "Back" });
    await waitFor(() => expect(back.disabled).toBe(false));
    fireEvent.click(back);
    expect(screen.getByLabelText<HTMLInputElement>("Hourly rate (€)").value).toBe("45");
    createResult = { data: "invoice-new", error: null };
    type("Invoice number", "INV-2026-012-2");
    click("Review invoice");
    click("Create invoice");

    expect(await screen.findByText("Invoice INV-2026-012-2 has been created.")).toBeTruthy();
  });

  it("can invoice only a fixed price to a student without classes", async () => {
    renderWithQueries(<Billing />);
    fireEvent.click(await screen.findByRole("button", { name: "Create invoice for another student" }));
    await screen.findByRole("option", { name: "Another Student (another@example.com)" });
    type("Student", "user-2");
    await waitFor(() =>
      expect(screen.getByLabelText<HTMLInputElement>("Invoice number").value).toBe("INV-2026-012"),
    );
    expect(screen.queryByLabelText("Hourly rate (€)")).toBeNull();
    click("Add a fixed-price line");
    type("Description", "Question bank");
    type("Amount (€)", "99,50");
    click("Review invoice");
    click("Create invoice");

    await screen.findByText(/has been created/);
    expect(createCalls()[0][1]).toMatchObject({
      _student_id: "user-2",
      _student_name: "Another Student",
      _hourly_rate: null,
      _class_ids: [],
      _extra_lines: [{ line_date: TODAY, description: "Question bank", amount: 99.5 }],
    });
  });

  it("shows the chosen names, but suggests the account name for the invoice", async () => {
    tables.student_names = listOf([
      { student_id: "user-1", display_name: "Testy" },
      { student_id: "user-2", display_name: "Nicky" },
    ]);
    const billTo = () => screen.getByLabelText<HTMLInputElement>("Bill to").value;
    renderWithQueries(<Billing />);

    fireEvent.click(await screen.findByRole("button", { name: "Create invoice: Testy" }));
    expect(billTo()).toBe("Test Student");
    fireEvent.click(screen.getByRole("button", { name: "Close" }));

    fireEvent.click(await screen.findByRole("button", { name: "Create invoice for another student" }));
    await screen.findByRole("option", { name: "Nicky (another@example.com)" });
    type("Student", "user-2");
    expect(billTo()).toBe("Another Student");
  });

  it("does not offer invoiced classes again, nor a change of their charge", async () => {
    tables.invoices = listOf([makeInvoice({ invoice_lines: [makeLine({ class_id: "a" })] })]);
    await openForm();

    expect(screen.getAllByRole("checkbox")).toHaveLength(1);
    expect(screen.getByRole("checkbox", { name: /Physics/ })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Close" }));

    const bill = within(await screen.findByRole("region", { name: "Test Student" }));
    expect(bill.getByText("On invoice INV-2026-012")).toBeTruthy();
    expect(bill.queryByRole("button", { name: "Mark a justified reason: Calculus" })).toBeNull();
    expect(bill.getByRole("button", { name: "Mark a justified reason: Physics" })).toBeTruthy();
  });

  it("asks for the payment details before the first invoice", async () => {
    tables.invoice_settings = fakeQuery({ data: null, error: null });
    tables.invoice_settings.upsert.mockReturnValue(fakeQuery({ data: [{ id: true }], error: null }));
    renderWithQueries(<Billing />);
    await screen.findByRole("region", { name: "Test Student" });
    expect(screen.queryByRole("button", { name: /^Create invoice/ })).toBeNull();

    type("Bank name", "Example Bank");
    type("Account name", "Example Account");
    type("IBAN", "GB82 WEST 1234 5698 7654 33");
    type("Contact email", "invoices@example.com");
    click("Save payment details");
    expect(screen.getByText(/This IBAN is not correct/)).toBeTruthy();
    expect(tables.invoice_settings.upsert).not.toHaveBeenCalled();

    type("IBAN", "gb82west12345698765432");
    click("Save payment details");

    await waitFor(() => expect(mocks.toast).toHaveBeenCalledWith({ title: "Payment details saved" }));
    expect(tables.invoice_settings.upsert).toHaveBeenCalledWith({ id: true, ...DETAILS });
  });

  it("cancels an invoice only after a confirmation", async () => {
    tables.invoices = listOf([
      makeInvoice(),
      makeInvoice({ id: "invoice-2", number: "INV-2026-012-2", voided_at: "2026-12-19T10:00:00Z" }),
    ]);
    renderWithQueries(<Billing />);
    const list = within(await screen.findByRole("region", { name: "Invoices" }));
    expect(list.getAllByText("Cancelled")).toHaveLength(1);
    expect(list.queryByRole("button", { name: "Cancel invoice: INV-2026-012-2" })).toBeNull();

    click("Cancel invoice: INV-2026-012");
    expect(list.getByText(/The number stays used, and its classes can be invoiced again/)).toBeTruthy();
    expect(mocks.rpc).not.toHaveBeenCalledWith("void_invoice", expect.anything());
    click("Yes, cancel invoice");

    await waitFor(() => expect(mocks.toast).toHaveBeenCalledWith({ title: "Invoice cancelled" }));
    expect(mocks.rpc).toHaveBeenCalledWith("void_invoice", { _invoice_id: "invoice-1" });
  });
});
