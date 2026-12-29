-- Study materials: students can open only the files unlocked for them.
-- The old storage policy let any signed-in user read every file; the lock
-- existed only on the page. Materials are still unlocked by adding their
-- material_id to profiles.unlocked_materials, which users cannot change
-- themselves (see 20261229110000_protect_enrollment_fields.sql).

BEGIN;

-- The rule below relies on this list, so users must not be able to edit it.
-- The existing read policy keeps it visible to everyone.
ALTER TABLE public.materials ENABLE ROW LEVEL SECURITY;

-- SECURITY DEFINER, so the answer doesn't depend on the policies of the
-- tables it reads. It only answers for the signed-in user.
CREATE FUNCTION public.can_open_material(_file_name TEXT)
RETURNS BOOLEAN
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$
  SELECT public.has_role(auth.uid(), 'admin')
    OR EXISTS (
      SELECT 1
      FROM public.profiles p
      CROSS JOIN LATERAL unnest(p.unlocked_materials) AS u(material_id)
      -- Trims the same characters as the page, so nobody loses access to a
      -- file over a stray tab, line break or non-breaking space.
      JOIN public.materials m
        ON btrim(m.material_id::text, E' \t\r\n\u00A0') = btrim(u.material_id, E' \t\r\n\u00A0')
      WHERE p.user_id = auth.uid()
        -- The site opens the last part of the url, e.g. materials/file.pdf.
        AND regexp_replace(m.url, '^.*/', '') = _file_name
    )
$$;

REVOKE ALL ON FUNCTION public.can_open_material(TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.can_open_material(TEXT) TO authenticated;

-- Fails, and changes nothing, if the old policy isn't there under this name.
DROP POLICY "Acceso para alumnos enrolados en Bsc-Admissions b9j0vg_0" ON storage.objects;

CREATE POLICY "Students open their unlocked materials"
  ON storage.objects FOR SELECT TO authenticated
  USING (bucket_id = 'materials' AND public.can_open_material(name));

COMMIT;
