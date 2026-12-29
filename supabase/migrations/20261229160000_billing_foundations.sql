-- Foundations for monthly invoices. Run after 20261229150000_late_cancellation.sql.
-- Students pay at the end of each month for the classes that took place and for
-- late cancellations, unless the owner waives the charge (e.g. illness).
-- Prices, invoice numbers and the invoices themselves come later.

BEGIN;

-- Set by admins only: students have no UPDATE policy on classes. Students can
-- read their own rows, so the reason is visible to them.
ALTER TABLE public.classes
  ADD COLUMN charge_waived BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN waive_reason TEXT CHECK (char_length(waive_reason) <= 500);

-- Everything that belongs on a monthly invoice, including waived items so they
-- can be reviewed. A confirmed class counts as completed once it has ended.
-- security_invoker applies the row-level security of public.classes: admins see
-- all rows, students only their own.
CREATE VIEW public.billable_classes
WITH (security_invoker = true)
AS
SELECT
  c.id,
  c.student_id,
  c.topic,
  c.starts_at,
  c.ends_at,
  (extract(epoch FROM c.ends_at - c.starts_at) / 60)::integer AS duration_minutes,
  CASE WHEN c.late_cancellation THEN 'late_cancellation' ELSE 'completed' END AS kind,
  c.charge_waived,
  c.waive_reason,
  -- First day of the month the class belongs to, in Delft time.
  date_trunc('month', c.starts_at AT TIME ZONE 'Europe/Amsterdam')::date AS billing_month
FROM public.classes c
WHERE (c.status = 'confirmed' AND c.ends_at <= now())
   OR c.late_cancellation;

REVOKE ALL ON public.billable_classes FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.billable_classes TO authenticated, service_role;

-- Same rules as before, reworded: late cancellations are charged. The site
-- recognises the late error by the words "less than 24 hours": keep them.
DROP FUNCTION public.cancel_class(UUID, BOOLEAN);

CREATE FUNCTION public.cancel_class(_class_id UUID, _accept_charge BOOLEAN DEFAULT false)
RETURNS VOID
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  _status TEXT;
  _starts_at TIMESTAMPTZ;
  _is_late BOOLEAN;
BEGIN
  SELECT c.status, c.starts_at INTO _status, _starts_at
  FROM public.classes c
  WHERE c.id = _class_id AND c.student_id = auth.uid()
  FOR UPDATE;

  IF NOT FOUND OR _status NOT IN ('pending', 'confirmed') OR _starts_at <= now() THEN
    RAISE EXCEPTION 'This class can no longer be cancelled here. Please contact us.';
  END IF;

  _is_late := _status = 'confirmed' AND _starts_at <= now() + interval '24 hours';
  IF _is_late AND _accept_charge IS NOT TRUE THEN
    RAISE EXCEPTION 'This class starts in less than 24 hours, so it will be charged in full. Please confirm that you still want to cancel.';
  END IF;

  UPDATE public.classes c
  SET status = 'cancelled', cancelled_by = 'student', late_cancellation = _is_late
  WHERE c.id = _class_id;
END;
$$;

REVOKE ALL ON FUNCTION public.cancel_class(UUID, BOOLEAN) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.cancel_class(UUID, BOOLEAN) TO authenticated;

COMMIT;
