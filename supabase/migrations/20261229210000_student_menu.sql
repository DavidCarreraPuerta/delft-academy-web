-- Student Menu of the admin area: personal files for one student, the name the
-- admin sees for a student, and control over status and unlocked materials.
-- Run after 20261229200000_exercise_hand_in.sql.

BEGIN;

-- ---------------------------------------------------------------------------
-- Names chosen by the admin
-- ---------------------------------------------------------------------------

-- Not a profiles column: students can read and edit their own profile.
CREATE TABLE public.student_names (
  student_id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  display_name TEXT NOT NULL CHECK (char_length(btrim(display_name)) BETWEEN 1 AND 100)
);

ALTER TABLE public.student_names ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.student_names FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.student_names TO authenticated;

CREATE POLICY "Admins manage student names"
  ON public.student_names FOR ALL TO authenticated
  USING ((SELECT public.has_role(auth.uid(), 'admin')))
  WITH CHECK ((SELECT public.has_role(auth.uid(), 'admin')));

-- ---------------------------------------------------------------------------
-- Personal files
-- ---------------------------------------------------------------------------

CREATE TABLE public.student_files (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  student_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  kind TEXT NOT NULL
    CHECK (kind IN ('notes', 'corrected_homework', 'corrected_exercises', 'other')),
  -- For example AE1. Empty for other files.
  class_code TEXT CHECK (class_code ~ '^[A-Z]+[0-9]+$'),
  -- Only for other files.
  title TEXT CHECK (char_length(btrim(title)) BETWEEN 1 AND 120),
  -- In the student-files bucket: <student id>/<random id>.<extension>
  file_path TEXT NOT NULL UNIQUE,
  uploaded_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  -- One file per student, class and kind. Other files have no class_code, and
  -- empty values never count as equal, so there can be any number of those.
  UNIQUE (student_id, kind, class_code),
  CHECK ((kind = 'other') = (class_code IS NULL)),
  CHECK ((kind = 'other') = (title IS NOT NULL)),
  CHECK (file_path ~ ('^' || student_id::text || '/[A-Za-z0-9_-]+\.[A-Za-z0-9]+$'))
);

CREATE FUNCTION public.set_student_file_date()
RETURNS trigger
LANGUAGE plpgsql SET search_path = ''
AS $$
BEGIN
  NEW.uploaded_at := now();
  RETURN NEW;
END;
$$;

CREATE TRIGGER set_student_file_date
  BEFORE UPDATE ON public.student_files
  FOR EACH ROW
  WHEN (OLD.file_path IS DISTINCT FROM NEW.file_path)
  EXECUTE FUNCTION public.set_student_file_date();

ALTER TABLE public.student_files ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.student_files FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.student_files TO authenticated;

CREATE POLICY "Students view their own files"
  ON public.student_files FOR SELECT TO authenticated
  USING (student_id = (SELECT auth.uid()));

CREATE POLICY "Admins manage student files"
  ON public.student_files FOR ALL TO authenticated
  USING ((SELECT public.has_role(auth.uid(), 'admin')))
  WITH CHECK ((SELECT public.has_role(auth.uid(), 'admin')));

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES ('student-files', 'student-files', false, 26214400, ARRAY[
  'application/pdf',
  'image/jpeg',
  'image/png',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.ms-powerpoint',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  'application/vnd.ms-excel',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
]);

-- Only files that are still listed: a replaced file closes immediately.
CREATE POLICY "Students open their personal files"
  ON storage.objects FOR SELECT TO authenticated
  USING (
    bucket_id = 'student-files'
    AND EXISTS (
      SELECT 1 FROM public.student_files f
      WHERE f.file_path = objects.name
        AND f.student_id = (SELECT auth.uid())
    )
  );

CREATE POLICY "Admins manage personal files"
  ON storage.objects FOR ALL TO authenticated
  USING (bucket_id = 'student-files' AND (SELECT public.has_role(auth.uid(), 'admin')))
  WITH CHECK (bucket_id = 'student-files' AND (SELECT public.has_role(auth.uid(), 'admin')));

-- ---------------------------------------------------------------------------
-- Status and access
-- ---------------------------------------------------------------------------
-- Both functions run as their owner, so the protect_enrollment_fields trigger
-- lets them through. It still stops users who write to profiles directly.

-- An inactive student is 'pending': the live table allows only active, pending
-- and requested. An empty _programme keeps the current one.
CREATE FUNCTION public.set_student_status(
  _student_id UUID,
  _active BOOLEAN,
  _programme TEXT DEFAULT NULL,
  _lock_materials BOOLEAN DEFAULT false
)
RETURNS VOID
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
BEGIN
  IF NOT public.has_role(auth.uid(), 'admin') THEN
    RAISE EXCEPTION 'Only admins can change students.';
  END IF;
  IF _active IS NULL THEN
    RAISE EXCEPTION 'Please choose active or inactive.';
  END IF;
  IF _programme NOT IN ('bsc-aerospace', 'bsc-year-1', 'msc-bridge') THEN
    RAISE EXCEPTION 'This programme does not exist.';
  END IF;
  IF _active AND _programme IS NULL AND EXISTS (
    SELECT 1 FROM public.profiles p
    WHERE p.user_id = _student_id AND coalesce(btrim(p.target_programme), '') = ''
  ) THEN
    RAISE EXCEPTION 'Please choose a programme first.';
  END IF;

  UPDATE public.profiles p
  SET enrollment_status = CASE
        WHEN _active THEN 'active'
        WHEN p.enrollment_status = 'active' THEN 'pending'
        ELSE p.enrollment_status
      END,
      target_programme = coalesce(_programme, p.target_programme),
      unlocked_materials = CASE
        WHEN _lock_materials AND NOT _active THEN '{}'::text[]
        ELSE p.unlocked_materials
      END
  WHERE p.user_id = _student_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'This student does not exist.';
  END IF;
END;
$$;

-- Adds or removes only the given codes and returns the student's new list.
CREATE FUNCTION public.set_material_access(
  _student_id UUID,
  _codes TEXT[],
  _unlocked BOOLEAN
)
RETURNS TEXT[]
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  _changed TEXT[];
BEGIN
  IF NOT public.has_role(auth.uid(), 'admin') THEN
    RAISE EXCEPTION 'Only admins can change students.';
  END IF;
  IF _unlocked IS NULL THEN
    RAISE EXCEPTION 'Please choose locked or unlocked.';
  END IF;

  SELECT coalesce(array_agg(DISTINCT btrim(c.code, E' \t\r\n\u00A0')), '{}') INTO _changed
  FROM unnest(_codes) AS c(code)
  WHERE btrim(c.code, E' \t\r\n\u00A0') <> '';

  -- Class codes such as AE2H may be unlocked before their file exists.
  IF _unlocked AND EXISTS (
    SELECT 1 FROM unnest(_changed) AS c(code)
    WHERE c.code !~ '^[A-Z]+[0-9]+[LETNH][0-9]*$'
      AND NOT EXISTS (
        SELECT 1 FROM public.materials m
        WHERE btrim(m.material_id::text, E' \t\r\n\u00A0') = c.code
      )
  ) THEN
    RAISE EXCEPTION 'One of these files does not exist.';
  END IF;

  UPDATE public.profiles p
  SET unlocked_materials = ARRAY(
        SELECT u.code
        FROM unnest(p.unlocked_materials) WITH ORDINALITY AS u(code, position)
        WHERE btrim(u.code, E' \t\r\n\u00A0') <> ALL (_changed)
        ORDER BY u.position
      ) || CASE WHEN _unlocked THEN _changed ELSE '{}'::text[] END
  WHERE p.user_id = _student_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'This student does not exist.';
  END IF;

  -- Not RETURNING ... INTO: that fails if a user ever has two profile rows,
  -- which the live table doesn't prevent.
  RETURN ARRAY(
    SELECT DISTINCT u.code
    FROM public.profiles p
    CROSS JOIN LATERAL unnest(p.unlocked_materials) AS u(code)
    WHERE p.user_id = _student_id
  );
END;
$$;

REVOKE ALL ON FUNCTION public.set_student_file_date() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.set_student_status(UUID, BOOLEAN, TEXT, BOOLEAN) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.set_material_access(UUID, TEXT[], BOOLEAN) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.set_student_status(UUID, BOOLEAN, TEXT, BOOLEAN) TO authenticated;
GRANT EXECUTE ON FUNCTION public.set_material_access(UUID, TEXT[], BOOLEAN) TO authenticated;

COMMIT;
