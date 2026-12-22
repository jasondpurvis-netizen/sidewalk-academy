-- 004_staff_privacy.sql
-- Stops a team-member login reading what only leaders should see, and stops it
-- promoting itself.
--
-- WHAT WAS WRONG (checked 2026-12-22 with a real team-member login)
-- Almost every table carried a rule that said "any signed-in member of the
-- restaurant may read and write every row". The screens hid things by rank,
-- but the database did not. A brand-new team login could read:
--   every wage (pay_rates)
--   every staff record: address, date of birth, phone, emergency contact, wage
--   every time-off request with its reason
--   the leadership channel
--   draft schedules, clock punches, sales
-- and could write:
--   its own role to 'admin' (profiles), making itself an owner
--   anybody's roster position, the page-access settings, extra-access grants
--   the restaurant's join code and name
--
-- HOW THIS FIXES IT
-- Nothing existing is rewritten. Every rule added here is a RESTRICTIVE policy,
-- which narrows what the existing rules allow, plus one trigger on profiles and
-- one dropped policy. To undo it, run the block at the bottom.
--
-- WHO COUNTS AS A LEADER
-- The app works out rank by matching the name on a login to a name on the
-- roster, which anyone can type at sign-up. The database does not trust that.
-- It trusts a link row (day_items kind 'acctlink': login id -> roster name)
-- that only an owner or GM may write. No links exist when this runs, so every
-- login except an owner (profiles.role = 'admin') has team-level database
-- access until an owner links it to a roster name.
--
-- Rank: 5 owner/admin, 4 GM, 3 Manager, 2 Supervisor, 1 everyone else.

BEGIN;

-- ---------------------------------------------------------------------------
-- 1. Helpers. SECURITY DEFINER so they can read the rows the policies hide.
-- ---------------------------------------------------------------------------

-- The roster name this login is linked to, or NULL if no owner has linked it.
CREATE OR REPLACE FUNCTION public.my_linked_name()
RETURNS text LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT NULLIF(d.detail, '__none__')
    FROM public.day_items d
   WHERE d.tenant_id = public.current_tenant_id()
     AND d.kind = 'acctlink'
     AND d.title = auth.uid()::text
   ORDER BY d.id DESC
   LIMIT 1;
$$;

-- The roster name to use for "my own rows": the link if there is one, otherwise
-- the login's name where it matches exactly one roster name nobody else is
-- linked to. Used only for a person's own records, never for rank.
CREATE OR REPLACE FUNCTION public.my_roster_name()
RETURNS text LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  WITH me AS (
    SELECT lower(trim(p.name)) AS nm, p.name AS raw
      FROM public.profiles p WHERE p.id = auth.uid()
  ), roster AS (
    SELECT DISTINCT d.title
      FROM public.day_items d
     WHERE d.tenant_id = public.current_tenant_id()
       AND d.kind = 'pos' AND d.title IS NOT NULL
       AND d.title NOT IN (
         SELECT l.detail FROM public.day_items l
          WHERE l.tenant_id = public.current_tenant_id()
            AND l.kind = 'acctlink' AND l.title <> auth.uid()::text
            AND l.detail IS NOT NULL)
  ), exact AS (
    SELECT r.title FROM roster r, me WHERE lower(trim(r.title)) = me.nm
  ), firstname AS (
    SELECT r.title FROM roster r, me
     WHERE split_part(lower(trim(r.title)), ' ', 1) = me.nm
  )
  SELECT COALESCE(
    public.my_linked_name(),
    CASE WHEN (SELECT count(*) FROM exact) = 1 THEN (SELECT title FROM exact) END,
    CASE WHEN (SELECT count(*) FROM exact) = 0
          AND (SELECT count(*) FROM firstname) = 1 THEN (SELECT title FROM firstname) END,
    (SELECT raw FROM me)
  );
$$;

CREATE OR REPLACE FUNCTION public.my_rank()
RETURNS int LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT CASE
    WHEN public.is_admin() THEN 5
    ELSE COALESCE((
      SELECT CASE d.detail
               WHEN 'Owner' THEN 5
               WHEN 'GM' THEN 4
               WHEN 'General Manager' THEN 4
               WHEN 'Manager' THEN 3
               WHEN 'Asst. Manager' THEN 3
               WHEN 'Assistant Manager' THEN 3
               WHEN 'Supervisor' THEN 2
               ELSE 1 END
        FROM public.day_items d
       WHERE d.tenant_id = public.current_tenant_id()
         AND d.kind = 'pos'
         AND d.title = public.my_linked_name()
       ORDER BY d.id DESC
       LIMIT 1), 1)
  END;
$$;

-- "Extra access" the owner gave one person for one area (Settings).
CREATE OR REPLACE FUNCTION public.has_grant(p_page text)
RETURNS boolean LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE ok boolean := false;
BEGIN
  SELECT EXISTS (
    SELECT 1 FROM public.day_items d
     WHERE d.tenant_id = public.current_tenant_id()
       AND d.kind = 'usergrant'
       AND d.title = public.my_linked_name()
       AND (d.detail::jsonb -> 'pages') ? p_page
  ) INTO ok;
  RETURN COALESCE(ok, false);
EXCEPTION WHEN others THEN
  RETURN false;
END;
$$;

-- ---------------------------------------------------------------------------
-- 2. (Deliberately nothing.) No login is linked to the roster by this script.
--    The roster on 2026-12-22 was not the current team, so linking by name
--    would have handed leader access to former staff. Owners keep full access
--    through profiles.role = 'admin'. Everyone else is team-level until an
--    owner links them.
-- ---------------------------------------------------------------------------

-- ---------------------------------------------------------------------------
-- 3. Nobody promotes themselves. Role and restaurant on a profile change only
--    through join_restaurant / new_restaurant, or by an owner.
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.guard_profile_privileges()
RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  -- Inside join_restaurant / new_restaurant the current user is the function
  -- owner, not 'authenticated', so those two keep working untouched.
  IF current_user IN ('authenticated', 'anon') THEN
    IF TG_OP = 'INSERT' THEN
      NEW.role := 'team';
      NEW.tenant_id := NULL;
      NEW.active_tenant_id := NULL;
    ELSIF (NEW.role IS DISTINCT FROM OLD.role
           OR NEW.tenant_id IS DISTINCT FROM OLD.tenant_id)
          AND NOT public.is_admin() THEN
      RAISE EXCEPTION 'Only an owner can change a role or restaurant.';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS guard_profile_privileges ON public.profiles;
CREATE TRIGGER guard_profile_privileges
  BEFORE INSERT OR UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.guard_profile_privileges();

-- This one let any member update or delete any other member's profile. The app
-- only ever changes a person's own profile, which the other rules still allow.
DROP POLICY IF EXISTS "profiles_tenant_perm" ON public.profiles;

-- The restaurant's name, branding and join code: owners only.
DROP POLICY IF EXISTS "tenants_owner_only" ON public.tenants;
CREATE POLICY "tenants_owner_only" ON public.tenants
  AS RESTRICTIVE FOR UPDATE TO authenticated
  USING (public.is_admin()) WITH CHECK (public.is_admin());

-- ---------------------------------------------------------------------------
-- 4. day_items holds many kinds of row. Guard the sensitive kinds only.
--    profile = address, birthday, phone, emergency contact, wage
--    punch   = clock in/out      hourly = sales by hour
-- ---------------------------------------------------------------------------
DROP POLICY IF EXISTS "di_private_read" ON public.day_items;
CREATE POLICY "di_private_read" ON public.day_items
  AS RESTRICTIVE FOR SELECT TO authenticated
  USING (
    kind NOT IN ('profile', 'punch', 'hourly')
    OR (SELECT public.my_rank()) >= 3
    OR (SELECT public.has_grant('schedule'))
    OR (kind IN ('profile', 'punch') AND title = (SELECT public.my_roster_name()))
  );

-- Who may write the rows that decide access (roster position, page access,
-- extra access, login links) and the staff records.
CREATE OR REPLACE FUNCTION public.can_write_day_item(p_kind text, p_title text, p_detail text)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT
    p_kind NOT IN ('pos', 'perms', 'usergrant', 'acctlink', 'profile', 'hourly')
    OR (p_kind IN ('perms', 'usergrant', 'acctlink') AND public.my_rank() >= 4)
    OR (p_kind = 'pos' AND public.my_rank() >= 3
        AND (COALESCE(p_detail, '') NOT IN ('Owner', 'GM', 'General Manager')
             OR public.my_rank() >= 5))
    -- a new login adding itself to the roster, unassigned
    OR (p_kind = 'pos' AND p_detail = 'Unassigned'
        AND p_title = (SELECT p.name FROM public.profiles p WHERE p.id = auth.uid()))
    OR (p_kind IN ('profile', 'hourly')
        AND (public.my_rank() >= 3 OR public.has_grant('schedule')))
    -- a person's own contact details
    OR (p_kind = 'profile' AND p_title = public.my_roster_name());
$$;

DROP POLICY IF EXISTS "di_guard_insert" ON public.day_items;
CREATE POLICY "di_guard_insert" ON public.day_items
  AS RESTRICTIVE FOR INSERT TO authenticated
  WITH CHECK (public.can_write_day_item(kind, title, detail));

DROP POLICY IF EXISTS "di_guard_update" ON public.day_items;
CREATE POLICY "di_guard_update" ON public.day_items
  AS RESTRICTIVE FOR UPDATE TO authenticated
  USING (public.can_write_day_item(kind, title, detail))
  WITH CHECK (public.can_write_day_item(kind, title, detail));

DROP POLICY IF EXISTS "di_guard_delete" ON public.day_items;
CREATE POLICY "di_guard_delete" ON public.day_items
  AS RESTRICTIVE FOR DELETE TO authenticated
  USING (public.can_write_day_item(kind, title, detail));

-- ---------------------------------------------------------------------------
-- 5. Pay, sales, new-hire paperwork: Manager and up (or a schedule grant,
--    because building a schedule needs labour cost and the sales forecast).
-- ---------------------------------------------------------------------------
DROP POLICY IF EXISTS "pay_leaders_only" ON public.pay_rates;
CREATE POLICY "pay_leaders_only" ON public.pay_rates
  AS RESTRICTIVE FOR ALL TO authenticated
  USING ((SELECT public.my_rank()) >= 3 OR (SELECT public.has_grant('schedule')))
  WITH CHECK ((SELECT public.my_rank()) >= 3);

DROP POLICY IF EXISTS "sales_leaders_only" ON public.day_sales;
CREATE POLICY "sales_leaders_only" ON public.day_sales
  AS RESTRICTIVE FOR ALL TO authenticated
  USING ((SELECT public.my_rank()) >= 3 OR (SELECT public.has_grant('schedule')))
  WITH CHECK ((SELECT public.my_rank()) >= 3 OR (SELECT public.has_grant('schedule')));

DROP POLICY IF EXISTS "hires_leaders_only" ON public.hires;
CREATE POLICY "hires_leaders_only" ON public.hires
  AS RESTRICTIVE FOR ALL TO authenticated
  USING ((SELECT public.my_rank()) >= 3) WITH CHECK ((SELECT public.my_rank()) >= 3);

DROP POLICY IF EXISTS "onboarding_leaders_only" ON public.onboarding_steps;
CREATE POLICY "onboarding_leaders_only" ON public.onboarding_steps
  AS RESTRICTIVE FOR ALL TO authenticated
  USING ((SELECT public.my_rank()) >= 3) WITH CHECK ((SELECT public.my_rank()) >= 3);

-- ---------------------------------------------------------------------------
-- 6. Time off: your own requests, or all of them if you approve time off.
-- ---------------------------------------------------------------------------
DROP POLICY IF EXISTS "timeoff_read_own_or_approver" ON public.time_off;
CREATE POLICY "timeoff_read_own_or_approver" ON public.time_off
  AS RESTRICTIVE FOR SELECT TO authenticated
  USING (
    user_id = auth.uid()
    OR person_name = (SELECT public.my_roster_name())
    OR (SELECT public.my_rank()) >= 3
    OR (SELECT public.has_grant('schedule'))
  );

DROP POLICY IF EXISTS "timeoff_insert_own_or_approver" ON public.time_off;
CREATE POLICY "timeoff_insert_own_or_approver" ON public.time_off
  AS RESTRICTIVE FOR INSERT TO authenticated
  WITH CHECK (
    (user_id = auth.uid() AND status = 'pending')
    OR (SELECT public.my_rank()) >= 3
    OR (SELECT public.has_grant('schedule'))
  );

-- Approving or declining is the approver's job; a person cannot approve their own.
DROP POLICY IF EXISTS "timeoff_update_approver" ON public.time_off;
CREATE POLICY "timeoff_update_approver" ON public.time_off
  AS RESTRICTIVE FOR UPDATE TO authenticated
  USING ((SELECT public.my_rank()) >= 3 OR (SELECT public.has_grant('schedule')))
  WITH CHECK ((SELECT public.my_rank()) >= 3 OR (SELECT public.has_grant('schedule')));

DROP POLICY IF EXISTS "timeoff_delete_own_or_approver" ON public.time_off;
CREATE POLICY "timeoff_delete_own_or_approver" ON public.time_off
  AS RESTRICTIVE FOR DELETE TO authenticated
  USING (
    user_id = auth.uid()
    OR (SELECT public.my_rank()) >= 3
    OR (SELECT public.has_grant('schedule'))
  );

-- ---------------------------------------------------------------------------
-- 7. Schedules: the team sees a week once it is published. Drafts are for the
--    people who build them.
-- ---------------------------------------------------------------------------
DROP POLICY IF EXISTS "shifts_published_or_scheduler" ON public.shifts;
CREATE POLICY "shifts_published_or_scheduler" ON public.shifts
  AS RESTRICTIVE FOR SELECT TO authenticated
  USING (
    (SELECT public.my_rank()) >= 3
    OR (SELECT public.has_grant('schedule'))
    OR EXISTS (SELECT 1 FROM public.published_weeks w
                WHERE w.tenant_id = shifts.tenant_id
                  AND w.week_start = date_trunc('week', shifts.on_date)::date)
  );

-- ---------------------------------------------------------------------------
-- 8. Messages: the leadership channel is for Supervisor and up, and so are the
--    replies and reactions on it.
-- ---------------------------------------------------------------------------
DROP POLICY IF EXISTS "posts_leadership_channel" ON public.posts;
CREATE POLICY "posts_leadership_channel" ON public.posts
  AS RESTRICTIVE FOR SELECT TO authenticated
  USING (channel IS DISTINCT FROM 'leadership' OR (SELECT public.my_rank()) >= 2);

DROP POLICY IF EXISTS "comments_follow_post" ON public.comments;
CREATE POLICY "comments_follow_post" ON public.comments
  AS RESTRICTIVE FOR SELECT TO authenticated
  USING (EXISTS (SELECT 1 FROM public.posts p WHERE p.id = comments.post_id));

DROP POLICY IF EXISTS "reactions_follow_post" ON public.reactions;
CREATE POLICY "reactions_follow_post" ON public.reactions
  AS RESTRICTIVE FOR SELECT TO authenticated
  USING (EXISTS (SELECT 1 FROM public.posts p WHERE p.id = reactions.post_id));

-- These two let any member edit or delete anybody's reply. Editing and deleting
-- your own, and an owner deleting any, are covered by the rules that stay.
DROP POLICY IF EXISTS "comments_del" ON public.comments;
DROP POLICY IF EXISTS "comments_edit" ON public.comments;

COMMIT;

-- ---------------------------------------------------------------------------
-- NOT COVERED HERE (still open; lower risk, bigger change)
--   A team login can still change or delete other people's shifts, availability,
--   checklist runs, log entries and reactions through the database.
--   progress and channels have no per-restaurant rule at all.
--   The app still works out rank from the typed name; the database no longer
--   does, so a name-match "manager" sees manager screens with nothing in them.
--
-- TO UNDO, if anything misbehaves:
--   BEGIN;
--   DROP POLICY IF EXISTS "di_private_read" ON public.day_items;
--   DROP POLICY IF EXISTS "di_guard_insert" ON public.day_items;
--   DROP POLICY IF EXISTS "di_guard_update" ON public.day_items;
--   DROP POLICY IF EXISTS "di_guard_delete" ON public.day_items;
--   DROP POLICY IF EXISTS "pay_leaders_only" ON public.pay_rates;
--   DROP POLICY IF EXISTS "sales_leaders_only" ON public.day_sales;
--   DROP POLICY IF EXISTS "hires_leaders_only" ON public.hires;
--   DROP POLICY IF EXISTS "onboarding_leaders_only" ON public.onboarding_steps;
--   DROP POLICY IF EXISTS "timeoff_read_own_or_approver" ON public.time_off;
--   DROP POLICY IF EXISTS "timeoff_insert_own_or_approver" ON public.time_off;
--   DROP POLICY IF EXISTS "timeoff_update_approver" ON public.time_off;
--   DROP POLICY IF EXISTS "timeoff_delete_own_or_approver" ON public.time_off;
--   DROP POLICY IF EXISTS "shifts_published_or_scheduler" ON public.shifts;
--   DROP POLICY IF EXISTS "posts_leadership_channel" ON public.posts;
--   DROP POLICY IF EXISTS "comments_follow_post" ON public.comments;
--   DROP POLICY IF EXISTS "reactions_follow_post" ON public.reactions;
--   DROP POLICY IF EXISTS "tenants_owner_only" ON public.tenants;
--   DROP TRIGGER IF EXISTS guard_profile_privileges ON public.profiles;
--   CREATE POLICY "profiles_tenant_perm" ON public.profiles FOR ALL TO authenticated
--     USING ((tenant_id = current_tenant_id()) OR (id = auth.uid()))
--     WITH CHECK ((tenant_id = current_tenant_id()) OR (id = auth.uid()));
--   CREATE POLICY "comments_del" ON public.comments FOR DELETE TO authenticated USING (true);
--   CREATE POLICY "comments_edit" ON public.comments FOR UPDATE TO authenticated
--     USING (true) WITH CHECK (true);
--   COMMIT;
-- The acctlink rows and the helper functions can stay; unused, they do nothing.
