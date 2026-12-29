-- Invoices. Run after 20261229160000_billing_foundations.sql.
-- An invoice is a snapshot: later changes to a class, a profile or the bank
-- details never alter it. Admins read invoices, and create or void them only
-- through the functions below. Bank details are typed into the admin area and
-- must never be written in this repository.

BEGIN;

-- ---------------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------------

-- A single row with the payment details printed on new invoices.
CREATE TABLE public.invoice_settings (
  id BOOLEAN PRIMARY KEY DEFAULT true CHECK (id),
  bank_name TEXT NOT NULL CHECK (char_length(btrim(bank_name)) BETWEEN 1 AND 100),
  account_name TEXT NOT NULL CHECK (char_length(btrim(account_name)) BETWEEN 1 AND 100),
  iban TEXT NOT NULL CHECK (char_length(btrim(iban)) BETWEEN 15 AND 42),
  contact_email TEXT NOT NULL CHECK (char_length(btrim(contact_email)) BETWEEN 3 AND 200),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TRIGGER update_invoice_settings_updated_at
  BEFORE UPDATE ON public.invoice_settings
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE TABLE public.invoices (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  number TEXT NOT NULL UNIQUE CHECK (number ~ '^INV-[0-9]{4}-[0-9]{3}(-[0-9]{1,4})?$'),
  -- Kept when the student's account is deleted.
  student_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  student_name TEXT NOT NULL CHECK (char_length(student_name) BETWEEN 1 AND 200),
  billing_month DATE NOT NULL CHECK (extract(day FROM billing_month) = 1),
  invoice_date DATE NOT NULL,
  -- Postgres sorts NaN above every number, so it is excluded explicitly.
  total NUMERIC(10, 2) NOT NULL CHECK (total > 0 AND total <> 'NaN'),
  currency TEXT NOT NULL DEFAULT 'EUR' CHECK (currency = 'EUR'),
  bank_name TEXT NOT NULL,
  account_name TEXT NOT NULL,
  iban TEXT NOT NULL,
  contact_email TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  voided_at TIMESTAMPTZ
);

CREATE INDEX invoices_month_idx ON public.invoices (billing_month);

CREATE TABLE public.invoice_lines (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  invoice_id UUID NOT NULL REFERENCES public.invoices(id) ON DELETE CASCADE,
  position INTEGER NOT NULL,
  -- UNIQUE: a class can be on one invoice only. Emptied when that is voided.
  class_id UUID UNIQUE REFERENCES public.classes(id) ON DELETE SET NULL,
  line_date DATE NOT NULL,
  description TEXT NOT NULL CHECK (char_length(description) BETWEEN 1 AND 200),
  -- Empty for fixed-price lines.
  hours NUMERIC(6, 2),
  hourly_rate NUMERIC(10, 2) CHECK (hourly_rate <> 'NaN'),
  amount NUMERIC(10, 2) NOT NULL CHECK (amount <> 'NaN'),
  UNIQUE (invoice_id, position),
  CHECK ((hours IS NULL) = (hourly_rate IS NULL))
);

ALTER TABLE public.invoice_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.invoices ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.invoice_lines ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.invoice_settings, public.invoices, public.invoice_lines
  FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE ON public.invoice_settings TO authenticated;
GRANT SELECT ON public.invoices, public.invoice_lines TO authenticated;

CREATE POLICY "Admins manage invoice settings"
  ON public.invoice_settings FOR ALL TO authenticated
  USING (public.has_role(auth.uid(), 'admin'))
  WITH CHECK (public.has_role(auth.uid(), 'admin'));

CREATE POLICY "Admins view invoices"
  ON public.invoices FOR SELECT TO authenticated
  USING (public.has_role(auth.uid(), 'admin'));

CREATE POLICY "Admins view invoice lines"
  ON public.invoice_lines FOR SELECT TO authenticated
  USING (public.has_role(auth.uid(), 'admin'));

-- ---------------------------------------------------------------------------
-- Functions
-- ---------------------------------------------------------------------------

-- INV-YEAR-MONTH, e.g. INV-2026-012 for December. Numbers must be unique, so
-- further invoices in the same month get -2, -3, ... Voided numbers stay used.
CREATE FUNCTION public.next_invoice_number(_billing_month DATE)
RETURNS TEXT
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  _base TEXT := 'INV-' || to_char(_billing_month, 'YYYY') || '-0' || to_char(_billing_month, 'MM');
  _number TEXT := _base;
  _n INTEGER := 1;
BEGIN
  IF NOT public.has_role(auth.uid(), 'admin') THEN
    RAISE EXCEPTION 'Only admins can manage invoices.';
  END IF;
  WHILE EXISTS (SELECT 1 FROM public.invoices i WHERE i.number = _number) LOOP
    _n := _n + 1;
    _number := _base || '-' || _n;
  END LOOP;
  RETURN _number;
END;
$$;

-- _class_ids are the classes the admin saw in the preview. Hours and amounts
-- are calculated here. _extra_lines: [{"line_date", "description", "amount"}].
CREATE FUNCTION public.create_invoice(
  _number TEXT,
  _student_id UUID,
  _student_name TEXT,
  _billing_month DATE,
  _invoice_date DATE,
  _hourly_rate NUMERIC,
  _class_ids UUID[],
  _extra_lines JSONB DEFAULT '[]'::jsonb
)
RETURNS UUID
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  _ids UUID[] := coalesce(_class_ids, '{}'::uuid[]);
  _rate NUMERIC(10, 2) := round(_hourly_rate, 2);
  _settings public.invoice_settings%ROWTYPE;
  _invoice_id UUID := gen_random_uuid();
  _total NUMERIC(10, 2);
BEGIN
  IF NOT public.has_role(auth.uid(), 'admin') THEN
    RAISE EXCEPTION 'Only admins can manage invoices.';
  END IF;
  IF _student_id IS NULL OR _billing_month IS NULL OR _invoice_date IS NULL THEN
    RAISE EXCEPTION 'The student, month and invoice date are required.';
  END IF;
  IF cardinality(_ids) > 0 AND (_rate IS NULL OR _rate <= 0) THEN
    RAISE EXCEPTION 'Please enter an hourly rate above zero.';
  END IF;

  SELECT * INTO _settings FROM public.invoice_settings;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Please fill in the payment details first.';
  END IF;

  -- Locked so a class can't be waived or changed while it is being invoiced.
  PERFORM 1 FROM public.classes c WHERE c.id = ANY (_ids) ORDER BY c.id FOR UPDATE;
  IF (
    SELECT count(*) FROM public.billable_classes b
    WHERE b.id = ANY (_ids)
      AND b.student_id = _student_id
      AND b.billing_month = _billing_month
      AND NOT b.charge_waived
  ) <> cardinality(_ids) THEN
    RAISE EXCEPTION 'Some classes have changed. Please refresh and check the invoice again.';
  END IF;

  WITH lines AS (
    SELECT b.id AS class_id,
           (b.starts_at AT TIME ZONE 'Europe/Amsterdam')::date AS line_date,
           CASE WHEN b.kind = 'late_cancellation'
             THEN b.topic || ' (late cancellation)' ELSE b.topic END AS description,
           round(b.duration_minutes / 60.0, 2) AS hours,
           _rate AS hourly_rate,
           round(round(b.duration_minutes / 60.0, 2) * _rate, 2) AS amount,
           0 AS sort_group, b.starts_at AS sort_time, 0::bigint AS sort_index
    FROM public.billable_classes b
    WHERE b.id = ANY (_ids)
    UNION ALL
    SELECT NULL, (e.item ->> 'line_date')::date, btrim(e.item ->> 'description'),
           NULL, NULL, round((e.item ->> 'amount')::numeric, 2),
           1, NULL, e.idx
    FROM jsonb_array_elements(coalesce(_extra_lines, '[]'::jsonb)) WITH ORDINALITY AS e(item, idx)
  ),
  totals AS (SELECT coalesce(sum(l.amount), 0) AS total FROM lines l),
  new_invoice AS (
    INSERT INTO public.invoices (
      id, number, student_id, student_name, billing_month, invoice_date, total,
      bank_name, account_name, iban, contact_email
    )
    SELECT _invoice_id, btrim(_number), _student_id, btrim(_student_name),
           _billing_month, _invoice_date, t.total,
           _settings.bank_name, _settings.account_name, _settings.iban, _settings.contact_email
    FROM totals t
    RETURNING id, total
  ),
  new_lines AS (
    INSERT INTO public.invoice_lines (
      invoice_id, position, class_id, line_date, description, hours, hourly_rate, amount
    )
    SELECT n.id, row_number() OVER (ORDER BY l.sort_group, l.sort_time, l.sort_index),
           l.class_id, l.line_date, l.description, l.hours, l.hourly_rate, l.amount
    FROM lines l CROSS JOIN new_invoice n
  )
  SELECT n.total INTO _total FROM new_invoice n;

  RETURN _invoice_id;
EXCEPTION
  WHEN unique_violation THEN
    RAISE EXCEPTION 'That invoice number is already used, or a class is already on another invoice. Please refresh and try again.';
END;
$$;

-- Keeps the invoice as a record and frees its classes for a new one.
CREATE FUNCTION public.void_invoice(_invoice_id UUID)
RETURNS VOID
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
BEGIN
  IF NOT public.has_role(auth.uid(), 'admin') THEN
    RAISE EXCEPTION 'Only admins can manage invoices.';
  END IF;
  UPDATE public.invoices SET voided_at = now()
  WHERE id = _invoice_id AND voided_at IS NULL;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'This invoice does not exist or was already cancelled.';
  END IF;
  UPDATE public.invoice_lines SET class_id = NULL WHERE invoice_id = _invoice_id;
END;
$$;

-- An invoiced class must keep its charge until the invoice is voided.
CREATE FUNCTION public.protect_invoiced_charge()
RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
BEGIN
  IF EXISTS (SELECT 1 FROM public.invoice_lines l WHERE l.class_id = OLD.id) THEN
    RAISE EXCEPTION 'This class is already on an invoice. Cancel that invoice first.';
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER protect_invoiced_charge
  BEFORE UPDATE ON public.classes
  FOR EACH ROW
  WHEN (OLD.charge_waived IS DISTINCT FROM NEW.charge_waived
     OR OLD.late_cancellation IS DISTINCT FROM NEW.late_cancellation
     OR OLD.student_id IS DISTINCT FROM NEW.student_id
     OR OLD.status IS DISTINCT FROM NEW.status
     OR OLD.starts_at IS DISTINCT FROM NEW.starts_at
     OR OLD.ends_at IS DISTINCT FROM NEW.ends_at)
  EXECUTE FUNCTION public.protect_invoiced_charge();

-- Tightens the check from 20261229150000: it also accepted an empty cancelled_by.
ALTER TABLE public.classes
  DROP CONSTRAINT classes_late_cancellation_check,
  ADD CONSTRAINT classes_late_cancellation_check CHECK (
    NOT late_cancellation
    OR (status = 'cancelled' AND cancelled_by IS NOT DISTINCT FROM 'student')
  );

REVOKE ALL ON FUNCTION public.next_invoice_number(DATE) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.create_invoice(TEXT, UUID, TEXT, DATE, DATE, NUMERIC, UUID[], JSONB) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.void_invoice(UUID) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.protect_invoiced_charge() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.next_invoice_number(DATE) TO authenticated;
GRANT EXECUTE ON FUNCTION public.create_invoice(TEXT, UUID, TEXT, DATE, DATE, NUMERIC, UUID[], JSONB) TO authenticated;
GRANT EXECUTE ON FUNCTION public.void_invoice(UUID) TO authenticated;

COMMIT;
