-- Stop users from giving themselves paid access.
-- The profile policies only check who owns the row, so without this a signed-in
-- user can set their own enrollment_status, unlocked_materials or role through
-- the API. New profiles also defaulted to 'active'.
--
-- Forbidden changes are ignored rather than rejected, so sign-up and onboarding
-- (which write enrollment_status = 'pending') keep working. Activate students
-- and unlock materials from the Supabase dashboard or SQL editor.
-- Existing rows are not changed.

BEGIN;

ALTER TABLE public.profiles ALTER COLUMN enrollment_status SET DEFAULT 'pending';

-- Must stay SECURITY INVOKER: as SECURITY DEFINER, current_user would be the
-- function owner and every caller would pass the first check.
CREATE FUNCTION public.protect_enrollment_fields()
RETURNS trigger
LANGUAGE plpgsql SECURITY INVOKER SET search_path = ''
AS $$
BEGIN
  IF current_user NOT IN ('anon', 'authenticated') THEN
    RETURN NEW;
  END IF;

  IF TG_OP = 'INSERT' THEN
    NEW.enrollment_status := 'pending';
    NEW.unlocked_materials := '{}';
    NEW.role := 'student';
    RETURN NEW;
  END IF;

  NEW.unlocked_materials := OLD.unlocked_materials;
  NEW.role := OLD.role;

  IF OLD.enrollment_status = 'active' AND OLD.target_programme IS NULL
    AND NEW.target_programme IS NOT NULL THEN
    -- Only active through the old column default: finishing onboarding puts
    -- them in the normal queue.
    NEW.enrollment_status := 'pending';
  ELSIF OLD.enrollment_status = 'active' THEN
    -- Active students cannot switch programme or reset themselves to pending.
    NEW.enrollment_status := OLD.enrollment_status;
    NEW.target_programme := OLD.target_programme;
  ELSIF NEW.enrollment_status IS DISTINCT FROM 'pending' THEN
    NEW.enrollment_status := OLD.enrollment_status;
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER protect_enrollment_fields
  BEFORE INSERT OR UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.protect_enrollment_fields();

COMMIT;
