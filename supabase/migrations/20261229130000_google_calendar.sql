-- Google Calendar sync for the owner's calendar.
-- * Changes to classes are queued here and copied to Google by the
--   sync-google-calendar Edge Function.
-- * The function also stores when the owner's personal calendar is busy (times
--   only, no titles), and those times stop being bookable.

BEGIN;

-- ---------------------------------------------------------------------------
-- Tables (written by the Edge Function through service_role)
-- ---------------------------------------------------------------------------

-- No foreign key: a deleted class must stay queued so its event is removed.
CREATE TABLE public.class_google_queue (
  class_id UUID PRIMARY KEY,
  changed_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
  attempts INTEGER NOT NULL DEFAULT 0,
  last_error TEXT
);

CREATE TABLE public.google_busy_times (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  starts_at TIMESTAMPTZ NOT NULL,
  ends_at TIMESTAMPTZ NOT NULL,
  CHECK (ends_at > starts_at)
);

-- A single row, so the admin area can show whether the sync is working.
CREATE TABLE public.google_sync_status (
  id BOOLEAN PRIMARY KEY DEFAULT true CHECK (id),
  last_run_at TIMESTAMPTZ,
  last_success_at TIMESTAMPTZ,
  last_error TEXT
);
INSERT INTO public.google_sync_status DEFAULT VALUES;

ALTER TABLE public.class_google_queue ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.google_busy_times ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.google_sync_status ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.class_google_queue, public.google_busy_times, public.google_sync_status
  FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE
  ON public.class_google_queue, public.google_busy_times, public.google_sync_status
  TO service_role;
GRANT SELECT ON public.google_sync_status TO authenticated;

CREATE POLICY "Admins view Google sync status"
  ON public.google_sync_status FOR SELECT TO authenticated
  USING (public.has_role(auth.uid(), 'admin'));

-- ---------------------------------------------------------------------------
-- Queue every change to a class
-- ---------------------------------------------------------------------------

CREATE FUNCTION public.queue_class_for_google()
RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
BEGIN
  INSERT INTO public.class_google_queue AS q (class_id)
  VALUES (CASE WHEN TG_OP = 'DELETE' THEN OLD.id ELSE NEW.id END)
  ON CONFLICT (class_id) DO UPDATE
    SET changed_at = clock_timestamp(), attempts = 0, last_error = NULL;
  RETURN NULL;
END;
$$;

REVOKE ALL ON FUNCTION public.queue_class_for_google() FROM PUBLIC, anon, authenticated;

CREATE TRIGGER queue_class_for_google
  AFTER INSERT OR UPDATE OR DELETE ON public.classes
  FOR EACH ROW EXECUTE FUNCTION public.queue_class_for_google();

-- Upcoming classes that already exist.
INSERT INTO public.class_google_queue (class_id)
SELECT id FROM public.classes
WHERE status IN ('pending', 'confirmed') AND ends_at > now();

-- ---------------------------------------------------------------------------
-- Busy times from Google
-- ---------------------------------------------------------------------------

-- Replaces all busy times at once, so students never see a half-updated set.
CREATE FUNCTION public.replace_google_busy_times(_busy JSONB)
RETURNS VOID
LANGUAGE plpgsql SECURITY INVOKER SET search_path = ''
AS $$
BEGIN
  DELETE FROM public.google_busy_times WHERE true;
  INSERT INTO public.google_busy_times (starts_at, ends_at)
  SELECT b.starts_at, b.ends_at
  FROM jsonb_to_recordset(_busy) AS b(starts_at TIMESTAMPTZ, ends_at TIMESTAMPTZ)
  WHERE b.ends_at > b.starts_at;
END;
$$;

REVOKE ALL ON FUNCTION public.replace_google_busy_times(JSONB) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.replace_google_busy_times(JSONB) TO service_role;

-- Same as in 20261229120000_class_calendar.sql, plus google_busy_times.
CREATE OR REPLACE FUNCTION public.get_open_times(_from TIMESTAMPTZ, _to TIMESTAMPTZ)
RETURNS TABLE (starts_at TIMESTAMPTZ, ends_at TIMESTAMPTZ)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  _tz CONSTANT TEXT := 'Europe/Amsterdam';
  _lo TIMESTAMPTZ := greatest(_from, now() + interval '24 hours');
  _hi TIMESTAMPTZ := least(_to, now() + interval '56 days');
  _open TSTZMULTIRANGE;
  _busy TSTZMULTIRANGE;
BEGIN
  IF NOT (public.is_active_admission_student() OR public.has_role(auth.uid(), 'admin')) THEN
    RETURN;
  END IF;
  IF _from IS NULL OR _to IS NULL OR _lo >= _hi THEN
    RETURN;
  END IF;

  SELECT range_agg(tstzrange(w.s, w.e)) INTO _open
  FROM (
    SELECT (d.day::date + a.start_time) AT TIME ZONE _tz AS s,
           (d.day::date + a.end_time) AT TIME ZONE _tz AS e
    FROM generate_series(
      (_lo AT TIME ZONE _tz)::date::timestamp,
      (_hi AT TIME ZONE _tz)::date::timestamp,
      interval '1 day'
    ) AS d(day)
    JOIN public.class_availability a ON a.weekday = extract(dow FROM d.day)::int
  ) w
  WHERE w.s < w.e;

  SELECT range_agg(b.r) INTO _busy
  FROM (
    SELECT tstzrange(t.starts_at, t.ends_at) AS r
    FROM public.class_time_off t
    WHERE t.starts_at < _hi AND t.ends_at > _lo
    UNION ALL
    SELECT tstzrange(c.starts_at, c.ends_at)
    FROM public.classes c
    WHERE c.status IN ('pending', 'confirmed')
      AND c.starts_at < _hi AND c.ends_at > _lo
    UNION ALL
    SELECT tstzrange(g.starts_at, g.ends_at)
    FROM public.google_busy_times g
    WHERE g.starts_at < _hi AND g.ends_at > _lo
  ) b;

  RETURN QUERY
  SELECT lower(u.r), upper(u.r)
  FROM unnest(
    (coalesce(_open, '{}'::tstzmultirange) - coalesce(_busy, '{}'::tstzmultirange))
    * tstzmultirange(tstzrange(_lo, _hi))
  ) AS u(r)
  ORDER BY 1;
END;
$$;

COMMIT;
