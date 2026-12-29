-- Homework handed in by students: one PDF per student and class, stored as
-- <user id>/<class code>.pdf (e.g. <user id>/AE1.pdf). Uploading again replaces
-- it. A student may hand in for a class when its homework code (AE1H) is in
-- profiles.unlocked_materials, even if no homework PDF exists yet.

BEGIN;

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES ('homework', 'homework', false, 10485760, ARRAY['application/pdf']);

-- Only answers for the signed-in user.
CREATE FUNCTION public.can_hand_in_homework(_file_name TEXT)
RETURNS BOOLEAN
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.profiles p
    CROSS JOIN LATERAL unnest(p.unlocked_materials) AS u(material_id)
    WHERE p.user_id = auth.uid()
      AND btrim(u.material_id, E' \t\r\n\u00A0') ~ '^[A-Z]+[0-9]+H$'
      AND _file_name = auth.uid()::text || '/'
        || regexp_replace(btrim(u.material_id, E' \t\r\n\u00A0'), 'H$', '') || '.pdf'
  )
$$;

-- Students see their own files, also after losing access to a class.
CREATE POLICY "Students and admins view homework"
  ON storage.objects FOR SELECT TO authenticated
  USING (
    bucket_id = 'homework'
    AND (
      split_part(name, '/', 1) = (SELECT auth.uid())::text
      OR (SELECT public.has_role(auth.uid(), 'admin'))
    )
  );

CREATE POLICY "Students hand in homework"
  ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'homework' AND public.can_hand_in_homework(name));

-- Needed to replace a file. There is no DELETE policy on purpose.
CREATE POLICY "Students replace homework"
  ON storage.objects FOR UPDATE TO authenticated
  USING (bucket_id = 'homework' AND public.can_hand_in_homework(name))
  WITH CHECK (bucket_id = 'homework' AND public.can_hand_in_homework(name));

-- For the admin page. Files of deleted accounts stay listed, without a name.
CREATE FUNCTION public.list_homework()
RETURNS TABLE (
  file_path TEXT,
  class_code TEXT,
  first_name TEXT,
  last_name TEXT,
  email TEXT,
  handed_in_at TIMESTAMPTZ
)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = ''
AS $$
BEGIN
  IF NOT public.has_role(auth.uid(), 'admin') THEN
    RAISE EXCEPTION 'Only admins can see all homework.';
  END IF;
  RETURN QUERY
    SELECT o.name::text,
           regexp_replace(split_part(o.name, '/', 2), '\.pdf$', ''),
           p.first_name::text, p.last_name::text, p.email::text,
           coalesce(o.updated_at, o.created_at)
    FROM storage.objects o
    LEFT JOIN public.profiles p ON p.user_id::text = split_part(o.name, '/', 1)
    WHERE o.bucket_id = 'homework'
    ORDER BY 6 DESC;
END;
$$;

REVOKE ALL ON FUNCTION public.can_hand_in_homework(TEXT) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.list_homework() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.can_hand_in_homework(TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION public.list_homework() TO authenticated;

COMMIT;
