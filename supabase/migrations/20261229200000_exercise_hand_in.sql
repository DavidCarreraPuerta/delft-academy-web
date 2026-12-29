-- Students can also hand in completed exercises. Run after 20261229190000_homework.sql.
-- Same bucket, one PDF per student and class for each kind:
--   homework  (needs AE1H unlocked): <user id>/AE1.pdf
--   exercises (needs AE1E unlocked): <user id>/AE1E.pdf
-- list_homework() needs no change: its class_code is AE1 or AE1E.

CREATE OR REPLACE FUNCTION public.can_hand_in_homework(_file_name TEXT)
RETURNS BOOLEAN
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.profiles p
    CROSS JOIN LATERAL unnest(p.unlocked_materials) AS u(material_id)
    WHERE p.user_id = auth.uid()
      AND btrim(u.material_id, E' \t\r\n\u00A0') ~ '^[A-Z]+[0-9]+[HE]$'
      AND _file_name = auth.uid()::text || '/'
        || regexp_replace(btrim(u.material_id, E' \t\r\n\u00A0'), 'H$', '') || '.pdf'
  )
$$;
