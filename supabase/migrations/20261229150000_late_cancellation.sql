-- Late cancellations: students may now cancel a confirmed class during the last
-- 24 hours, but only after accepting that it is not refunded. The site takes no
-- payments, so this only records the outcome for the owner.

BEGIN;

ALTER TABLE public.classes
  ADD COLUMN late_cancellation BOOLEAN NOT NULL DEFAULT false,
  ADD CONSTRAINT classes_late_cancellation_check
    CHECK (NOT late_cancellation OR (status = 'cancelled' AND cancelled_by = 'student'));

-- Dropped rather than replaced: adding a parameter would create a second
-- function, and calls with only the class id would become ambiguous.
DROP FUNCTION public.cancel_class(UUID);

-- Free: pending requests until they start, and confirmed classes until 24 hours
-- before. Later, a confirmed class can be cancelled until it starts, without a
-- refund. The server decides which applies, so a student who opened the page
-- before the limit is never charged without having seen the warning.
CREATE FUNCTION public.cancel_class(_class_id UUID, _accept_no_refund BOOLEAN DEFAULT false)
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
  IF _is_late AND _accept_no_refund IS NOT TRUE THEN
    RAISE EXCEPTION 'This class starts in less than 24 hours, so it will not be refunded. Please confirm that you still want to cancel.';
  END IF;

  UPDATE public.classes c
  SET status = 'cancelled', cancelled_by = 'student', late_cancellation = _is_late
  WHERE c.id = _class_id;
END;
$$;

REVOKE ALL ON FUNCTION public.cancel_class(UUID, BOOLEAN) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.cancel_class(UUID, BOOLEAN) TO authenticated;

COMMIT;
