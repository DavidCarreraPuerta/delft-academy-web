-- Class calendar for active admission students.
-- Deliberately independent of bookings / tutors / tutor_availability.
-- Students read their own classes and write only through the functions below.
-- Admins (user_roles.role = 'admin') manage everything.

BEGIN;

-- ---------------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------------

-- Weekly opening hours, in Delft time (Europe/Amsterdam). weekday: 0 = Sunday.
CREATE TABLE public.class_availability (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  weekday SMALLINT NOT NULL CHECK (weekday BETWEEN 0 AND 6),
  start_time TIME NOT NULL,
  end_time TIME NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK (end_time > start_time)
);

CREATE TABLE public.class_time_off (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  starts_at TIMESTAMPTZ NOT NULL,
  ends_at TIMESTAMPTZ NOT NULL,
  reason TEXT CHECK (char_length(reason) <= 200),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK (ends_at > starts_at)
);

CREATE TABLE public.classes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  student_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  starts_at TIMESTAMPTZ NOT NULL,
  ends_at TIMESTAMPTZ NOT NULL,
  topic TEXT NOT NULL CHECK (char_length(topic) BETWEEN 1 AND 120),
  notes TEXT CHECK (char_length(notes) <= 1000),
  status TEXT NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'confirmed', 'declined', 'cancelled')),
  meeting_link TEXT CHECK (meeting_link ~* '^https?://' AND char_length(meeting_link) <= 500),
  reply TEXT CHECK (char_length(reply) <= 1000),
  cancelled_by TEXT CHECK (cancelled_by IN ('student', 'admin')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK (ends_at > starts_at),
  -- Two live classes can never overlap, even when requested simultaneously.
  CONSTRAINT classes_no_overlap EXCLUDE USING gist (
    tstzrange(starts_at, ends_at) WITH &&
  ) WHERE (status IN ('pending', 'confirmed'))
);

CREATE INDEX classes_student_starts_idx ON public.classes (student_id, starts_at);

CREATE TRIGGER update_classes_updated_at
  BEFORE UPDATE ON public.classes
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- ---------------------------------------------------------------------------
-- Row-level security
-- ---------------------------------------------------------------------------

ALTER TABLE public.class_availability ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.class_time_off ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.classes ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.class_availability, public.class_time_off, public.classes
  FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE
  ON public.class_availability, public.class_time_off, public.classes
  TO authenticated, service_role;

CREATE POLICY "Admins manage class availability"
  ON public.class_availability FOR ALL TO authenticated
  USING (public.has_role(auth.uid(), 'admin'))
  WITH CHECK (public.has_role(auth.uid(), 'admin'));

CREATE POLICY "Admins manage class time off"
  ON public.class_time_off FOR ALL TO authenticated
  USING (public.has_role(auth.uid(), 'admin'))
  WITH CHECK (public.has_role(auth.uid(), 'admin'));

CREATE POLICY "Admins manage classes"
  ON public.classes FOR ALL TO authenticated
  USING (public.has_role(auth.uid(), 'admin'))
  WITH CHECK (public.has_role(auth.uid(), 'admin'));

-- Read only: there is intentionally no student INSERT/UPDATE/DELETE policy.
CREATE POLICY "Students view their own classes"
  ON public.classes FOR SELECT TO authenticated
  USING (auth.uid() = student_id);

-- ---------------------------------------------------------------------------
-- Functions
-- ---------------------------------------------------------------------------

CREATE FUNCTION public.is_active_admission_student()
RETURNS BOOLEAN
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.profiles
    WHERE user_id = auth.uid()
      AND enrollment_status = 'active'
      AND target_programme = 'bsc-aerospace'
  )
$$;

-- Bookable windows between _from and _to: weekly hours minus time off and live
-- classes, limited to 24 hours .. 8 weeks from now. Exposes no other details.
CREATE FUNCTION public.get_open_times(_from TIMESTAMPTZ, _to TIMESTAMPTZ)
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

-- Error messages below are written for students and shown as they are.
CREATE FUNCTION public.request_class(
  _starts_at TIMESTAMPTZ,
  _duration_minutes INTEGER,
  _topic TEXT,
  _notes TEXT DEFAULT NULL
)
RETURNS UUID
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  _ends_at TIMESTAMPTZ;
  _id UUID;
BEGIN
  IF NOT public.is_active_admission_student() THEN
    RAISE EXCEPTION 'Only active admission students can request classes.';
  END IF;
  IF _duration_minutes IS NULL OR _duration_minutes NOT IN (60, 90, 120) THEN
    RAISE EXCEPTION 'Classes can be 60, 90 or 120 minutes long.';
  END IF;
  IF _starts_at IS NULL OR extract(epoch FROM _starts_at)::numeric % 900 <> 0 THEN
    RAISE EXCEPTION 'Classes must start on a quarter of an hour.';
  END IF;
  IF char_length(btrim(coalesce(_topic, ''))) NOT BETWEEN 1 AND 120 THEN
    RAISE EXCEPTION 'Please add a topic of up to 120 characters.';
  END IF;
  IF char_length(_notes) > 1000 THEN
    RAISE EXCEPTION 'Notes can be up to 1000 characters.';
  END IF;

  -- Serialise requests per student so the pending limit cannot be raced.
  PERFORM pg_advisory_xact_lock(hashtextextended(auth.uid()::text, 0));
  IF (SELECT count(*) FROM public.classes c
      WHERE c.student_id = auth.uid() AND c.status = 'pending' AND c.starts_at > now()) >= 5 THEN
    RAISE EXCEPTION 'You already have 5 requests waiting for an answer.';
  END IF;

  _ends_at := _starts_at + make_interval(mins => _duration_minutes);
  IF NOT EXISTS (
    SELECT 1 FROM public.get_open_times(_starts_at, _ends_at) o
    WHERE o.starts_at <= _starts_at AND o.ends_at >= _ends_at
  ) THEN
    RAISE EXCEPTION 'That time is not available. Please pick another one.';
  END IF;

  INSERT INTO public.classes (student_id, starts_at, ends_at, topic, notes)
  VALUES (auth.uid(), _starts_at, _ends_at, btrim(_topic), nullif(btrim(_notes), ''))
  RETURNING id INTO _id;
  RETURN _id;
EXCEPTION
  WHEN exclusion_violation OR deadlock_detected THEN
    RAISE EXCEPTION 'That time has just been taken. Please pick another one.';
END;
$$;

-- Pending requests can be withdrawn until they start; confirmed classes until
-- 24 hours before.
CREATE FUNCTION public.cancel_class(_class_id UUID)
RETURNS VOID
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
BEGIN
  UPDATE public.classes c
  SET status = 'cancelled', cancelled_by = 'student'
  WHERE c.id = _class_id
    AND c.student_id = auth.uid()
    AND (
      (c.status = 'pending' AND c.starts_at > now())
      OR (c.status = 'confirmed' AND c.starts_at > now() + interval '24 hours')
    );
  IF NOT FOUND THEN
    RAISE EXCEPTION 'This class can no longer be cancelled here. Please contact us.';
  END IF;
END;
$$;

REVOKE ALL ON FUNCTION public.is_active_admission_student() FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.get_open_times(TIMESTAMPTZ, TIMESTAMPTZ) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.request_class(TIMESTAMPTZ, INTEGER, TEXT, TEXT) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.cancel_class(UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_active_admission_student() TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_open_times(TIMESTAMPTZ, TIMESTAMPTZ) TO authenticated;
GRANT EXECUTE ON FUNCTION public.request_class(TIMESTAMPTZ, INTEGER, TEXT, TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION public.cancel_class(UUID) TO authenticated;

COMMIT;
