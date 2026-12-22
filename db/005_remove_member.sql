-- 005_remove_member.sql
-- Lets an owner take a login out of their restaurant (Settings -> Who can see
-- what -> Logins). The login itself still exists; it just belongs to no
-- restaurant, so it lands on the join screen and can read nothing here.
-- Change the join code afterwards so the person cannot rejoin.

BEGIN;

CREATE OR REPLACE FUNCTION public.remove_member(p_user uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE tid uuid := public.current_tenant_id();
BEGIN
  IF auth.uid() IS NULL OR NOT public.is_admin() THEN
    RAISE EXCEPTION 'Only an owner can remove a login.';
  END IF;
  IF p_user = auth.uid() THEN
    RAISE EXCEPTION 'You cannot remove yourself.';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.profiles WHERE id = p_user AND tenant_id = tid) THEN
    RAISE EXCEPTION 'That login is not in this restaurant.';
  END IF;
  IF EXISTS (SELECT 1 FROM public.profiles WHERE id = p_user AND role = 'admin') THEN
    RAISE EXCEPTION 'An owner cannot be removed here.';
  END IF;
  DELETE FROM public.day_items
   WHERE tenant_id = tid AND kind = 'acctlink' AND title = p_user::text;
  DELETE FROM public.memberships WHERE user_id = p_user AND tenant_id = tid;
  UPDATE public.profiles
     SET tenant_id = NULL, active_tenant_id = NULL, role = 'team'
   WHERE id = p_user;
END;
$$;

REVOKE ALL ON FUNCTION public.remove_member(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.remove_member(uuid) TO authenticated;

COMMIT;

-- TO UNDO: DROP FUNCTION public.remove_member(uuid);
