-- Emails about classes.
-- * To the owner: a student requested or cancelled a class.
-- * To the student: the owner accepted, declined or cancelled a class.
-- Status changes are queued here and sent by the send-class-emails Edge Function.
-- Classes that already exist are not queued.

BEGIN;

-- ---------------------------------------------------------------------------
-- Tables (the Edge Function uses them through service_role)
-- ---------------------------------------------------------------------------

-- No foreign key: the email about a class must survive the class.
CREATE TABLE public.class_emails (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  class_id UUID NOT NULL,
  kind TEXT NOT NULL CHECK (
    kind IN ('requested', 'cancelled_by_student', 'confirmed', 'declined', 'cancelled_by_admin')
  ),
  -- The class as it was at that moment, so later edits don't change the email.
  snapshot JSONB NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  sent_at TIMESTAMPTZ,
  skipped_reason TEXT,
  attempts INTEGER NOT NULL DEFAULT 0,
  -- Failed emails are retried with growing pauses.
  next_attempt_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  last_error TEXT,
  UNIQUE (class_id, kind)
);

CREATE INDEX class_emails_unsent_idx ON public.class_emails (created_at)
  WHERE sent_at IS NULL AND skipped_reason IS NULL;

-- A single row, so the admin area can show whether the emails are working.
CREATE TABLE public.class_email_status (
  id BOOLEAN PRIMARY KEY DEFAULT true CHECK (id),
  last_run_at TIMESTAMPTZ,
  last_success_at TIMESTAMPTZ,
  last_error TEXT
);
INSERT INTO public.class_email_status DEFAULT VALUES;

ALTER TABLE public.class_emails ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.class_email_status ENABLE ROW LEVEL SECURITY;

-- service_role is included because Supabase grants it everything by default.
REVOKE ALL ON public.class_emails, public.class_email_status
  FROM PUBLIC, anon, authenticated, service_role;
GRANT SELECT, UPDATE ON public.class_emails, public.class_email_status TO service_role;
GRANT SELECT ON public.class_email_status TO authenticated;

CREATE POLICY "Admins view class email status"
  ON public.class_email_status FOR SELECT TO authenticated
  USING (public.has_role(auth.uid(), 'admin'));

-- ---------------------------------------------------------------------------
-- Queue an email for every real status change
-- ---------------------------------------------------------------------------

CREATE FUNCTION public.queue_class_email()
RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  _kind TEXT;
BEGIN
  IF TG_OP = 'INSERT' THEN
    IF NEW.status = 'pending' THEN
      _kind := 'requested';
    END IF;
  ELSIF OLD.status = 'pending' AND NEW.status IN ('confirmed', 'declined') THEN
    _kind := NEW.status;
  ELSIF OLD.status IN ('pending', 'confirmed') AND NEW.status = 'cancelled' THEN
    -- Stays NULL, so no email, when cancelled_by is empty.
    _kind := CASE NEW.cancelled_by
      WHEN 'student' THEN 'cancelled_by_student'
      WHEN 'admin' THEN 'cancelled_by_admin'
    END;
  END IF;

  IF _kind IS NOT NULL THEN
    INSERT INTO public.class_emails (class_id, kind, snapshot)
    VALUES (
      NEW.id,
      _kind,
      jsonb_build_object(
        'student_id', NEW.student_id,
        'previous_status', CASE WHEN TG_OP = 'UPDATE' THEN OLD.status END,
        'topic', NEW.topic,
        'notes', NEW.notes,
        'starts_at', NEW.starts_at,
        'ends_at', NEW.ends_at,
        'meeting_link', NEW.meeting_link,
        'reply', NEW.reply
      )
    )
    ON CONFLICT (class_id, kind) DO NOTHING;
  END IF;
  RETURN NULL;
EXCEPTION
  -- A missing email is better than a failed booking.
  WHEN OTHERS THEN
    RAISE WARNING 'Could not queue the email for class %: %', NEW.id, SQLERRM;
    RETURN NULL;
END;
$$;

REVOKE ALL ON FUNCTION public.queue_class_email() FROM PUBLIC, anon, authenticated, service_role;

CREATE TRIGGER queue_class_email
  AFTER INSERT OR UPDATE OF status ON public.classes
  FOR EACH ROW EXECUTE FUNCTION public.queue_class_email();

COMMIT;
