-- 006_staff_write_rules.sql
-- 004 stopped a team login READING what it shouldn't. This stops it CHANGING
-- what it shouldn't. Before this, any signed-in member could edit or delete
-- anybody's shifts, availability, log entries, reactions and certifications
-- through the database, and training progress was readable across restaurants.
--
-- Same approach as 004: RESTRICTIVE policies on top of what exists. Undo block
-- at the bottom. Rank and grants come from my_rank() / has_grant() in 004.

BEGIN;

-- Schedules are built by Manager and up, or someone given Schedule access.
DROP POLICY IF EXISTS "shifts_write_scheduler_ins" ON public.shifts;
CREATE POLICY "shifts_write_scheduler_ins" ON public.shifts
  AS RESTRICTIVE FOR INSERT TO authenticated
  WITH CHECK ((SELECT public.my_rank()) >= 3 OR (SELECT public.has_grant('schedule')));
DROP POLICY IF EXISTS "shifts_write_scheduler_upd" ON public.shifts;
CREATE POLICY "shifts_write_scheduler_upd" ON public.shifts
  AS RESTRICTIVE FOR UPDATE TO authenticated
  USING ((SELECT public.my_rank()) >= 3 OR (SELECT public.has_grant('schedule')))
  WITH CHECK ((SELECT public.my_rank()) >= 3 OR (SELECT public.has_grant('schedule')));
DROP POLICY IF EXISTS "shifts_write_scheduler_del" ON public.shifts;
CREATE POLICY "shifts_write_scheduler_del" ON public.shifts
  AS RESTRICTIVE FOR DELETE TO authenticated
  USING ((SELECT public.my_rank()) >= 3 OR (SELECT public.has_grant('schedule')));

DROP POLICY IF EXISTS "pubweeks_scheduler_ins" ON public.published_weeks;
CREATE POLICY "pubweeks_scheduler_ins" ON public.published_weeks
  AS RESTRICTIVE FOR INSERT TO authenticated
  WITH CHECK ((SELECT public.my_rank()) >= 3 OR (SELECT public.has_grant('schedule')));
DROP POLICY IF EXISTS "pubweeks_scheduler_upd" ON public.published_weeks;
CREATE POLICY "pubweeks_scheduler_upd" ON public.published_weeks
  AS RESTRICTIVE FOR UPDATE TO authenticated
  USING ((SELECT public.my_rank()) >= 3 OR (SELECT public.has_grant('schedule')))
  WITH CHECK ((SELECT public.my_rank()) >= 3 OR (SELECT public.has_grant('schedule')));
DROP POLICY IF EXISTS "pubweeks_scheduler_del" ON public.published_weeks;
CREATE POLICY "pubweeks_scheduler_del" ON public.published_weeks
  AS RESTRICTIVE FOR DELETE TO authenticated
  USING ((SELECT public.my_rank()) >= 3 OR (SELECT public.has_grant('schedule')));

-- Availability: your own, or anyone's if you build schedules.
DROP POLICY IF EXISTS "avail_own_or_scheduler_ins" ON public.availability;
CREATE POLICY "avail_own_or_scheduler_ins" ON public.availability
  AS RESTRICTIVE FOR INSERT TO authenticated
  WITH CHECK (person_name = (SELECT public.my_roster_name())
    OR (SELECT public.my_rank()) >= 3 OR (SELECT public.has_grant('schedule')));
DROP POLICY IF EXISTS "avail_own_or_scheduler_upd" ON public.availability;
CREATE POLICY "avail_own_or_scheduler_upd" ON public.availability
  AS RESTRICTIVE FOR UPDATE TO authenticated
  USING (user_id = auth.uid() OR person_name = (SELECT public.my_roster_name())
    OR (SELECT public.my_rank()) >= 3 OR (SELECT public.has_grant('schedule')))
  WITH CHECK (user_id = auth.uid() OR person_name = (SELECT public.my_roster_name())
    OR (SELECT public.my_rank()) >= 3 OR (SELECT public.has_grant('schedule')));
DROP POLICY IF EXISTS "avail_own_or_scheduler_del" ON public.availability;
CREATE POLICY "avail_own_or_scheduler_del" ON public.availability
  AS RESTRICTIVE FOR DELETE TO authenticated
  USING (user_id = auth.uid() OR person_name = (SELECT public.my_roster_name())
    OR (SELECT public.my_rank()) >= 3 OR (SELECT public.has_grant('schedule')));

-- Shift log: you write as yourself; you or a leader can change or remove it.
DROP POLICY IF EXISTS "log_insert_self" ON public.log_entries;
CREATE POLICY "log_insert_self" ON public.log_entries
  AS RESTRICTIVE FOR INSERT TO authenticated WITH CHECK (author_id = auth.uid());
DROP POLICY IF EXISTS "log_update_own_or_leader" ON public.log_entries;
CREATE POLICY "log_update_own_or_leader" ON public.log_entries
  AS RESTRICTIVE FOR UPDATE TO authenticated
  USING (author_id = auth.uid() OR (SELECT public.my_rank()) >= 2)
  WITH CHECK (author_id = auth.uid() OR (SELECT public.my_rank()) >= 2);
DROP POLICY IF EXISTS "log_delete_own_or_leader" ON public.log_entries;
CREATE POLICY "log_delete_own_or_leader" ON public.log_entries
  AS RESTRICTIVE FOR DELETE TO authenticated
  USING (author_id = auth.uid() OR (SELECT public.my_rank()) >= 2);

-- Reactions and read-markers are personal.
DROP POLICY IF EXISTS "reactions_insert_self" ON public.reactions;
CREATE POLICY "reactions_insert_self" ON public.reactions
  AS RESTRICTIVE FOR INSERT TO authenticated WITH CHECK (user_id = auth.uid());
DROP POLICY IF EXISTS "reactions_update_self" ON public.reactions;
CREATE POLICY "reactions_update_self" ON public.reactions
  AS RESTRICTIVE FOR UPDATE TO authenticated
  USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());
DROP POLICY IF EXISTS "reactions_delete_own" ON public.reactions;
CREATE POLICY "reactions_delete_own" ON public.reactions
  AS RESTRICTIVE FOR DELETE TO authenticated
  USING (user_id = auth.uid() OR public.is_admin()
    OR EXISTS (SELECT 1 FROM public.posts p WHERE p.id = reactions.post_id AND p.author_id = auth.uid()));

DROP POLICY IF EXISTS "reads_own" ON public.channel_reads;
CREATE POLICY "reads_own" ON public.channel_reads
  AS RESTRICTIVE FOR ALL TO authenticated
  USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());

-- Certifications are kept by Manager and up.
DROP POLICY IF EXISTS "certs_write_ins" ON public.certifications;
CREATE POLICY "certs_write_ins" ON public.certifications
  AS RESTRICTIVE FOR INSERT TO authenticated WITH CHECK ((SELECT public.my_rank()) >= 3);
DROP POLICY IF EXISTS "certs_write_upd" ON public.certifications;
CREATE POLICY "certs_write_upd" ON public.certifications
  AS RESTRICTIVE FOR UPDATE TO authenticated
  USING ((SELECT public.my_rank()) >= 3) WITH CHECK ((SELECT public.my_rank()) >= 3);
DROP POLICY IF EXISTS "certs_write_del" ON public.certifications;
CREATE POLICY "certs_write_del" ON public.certifications
  AS RESTRICTIVE FOR DELETE TO authenticated USING ((SELECT public.my_rank()) >= 3);

-- Training progress: your own, or your restaurant's if you lead. It had no
-- per-restaurant rule, so every restaurant could read every other's.
DROP POLICY IF EXISTS "progress_own_or_my_team" ON public.progress;
CREATE POLICY "progress_own_or_my_team" ON public.progress
  AS RESTRICTIVE FOR SELECT TO authenticated
  USING (user_id = auth.uid()
    OR ((SELECT public.my_rank()) >= 2
        AND EXISTS (SELECT 1 FROM public.profiles p
                     WHERE p.id = progress.user_id
                       AND p.tenant_id = (SELECT public.current_tenant_id()))));

-- The app does not use this table; it was open to every signed-in user.
DROP POLICY IF EXISTS "channels_owner_only" ON public.channels;
CREATE POLICY "channels_owner_only" ON public.channels
  AS RESTRICTIVE FOR ALL TO authenticated
  USING (public.is_admin()) WITH CHECK (public.is_admin());

-- day_items: more kinds that only leaders read or write.
--   coract = write-ups, review = new-hire reviews, hiredoc = paperwork,
--   avreq = a request to change availability.
DROP POLICY IF EXISTS "di_private_read" ON public.day_items;
CREATE POLICY "di_private_read" ON public.day_items
  AS RESTRICTIVE FOR SELECT TO authenticated
  USING (
    kind NOT IN ('profile', 'punch', 'hourly', 'coract', 'review', 'hiredoc', 'wage', 'avreq')
    OR (SELECT public.my_rank()) >= 3
    OR (kind IN ('profile', 'punch', 'hourly', 'avreq') AND (SELECT public.has_grant('schedule')))
    OR (kind IN ('profile', 'punch', 'avreq') AND title = (SELECT public.my_roster_name()))
    OR (kind = 'coract' AND created_by = auth.uid())
  );

CREATE OR REPLACE FUNCTION public.can_write_day_item(p_kind text, p_title text, p_detail text)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT
    p_kind NOT IN ('pos', 'perms', 'usergrant', 'acctlink', 'profile', 'hourly',
                   'covrules', 'stations', 'area', 'archived', 'pubsnap', 'trackassign',
                   'trackstation', 'ojr', 'fcadj', 'avreview', 'prepcfg', 'csconfig',
                   'chandef', 'wage', 'laborbet', 'review', 'hiredoc',
                   'cltmpl', 'coract', 'avreq')
    OR (p_kind IN ('perms', 'usergrant', 'acctlink') AND public.my_rank() >= 4)
    OR (p_kind = 'pos' AND public.my_rank() >= 3
        AND (COALESCE(p_detail, '') NOT IN ('Owner', 'GM', 'General Manager')
             OR public.my_rank() >= 5))
    OR (p_kind = 'pos' AND p_detail = 'Unassigned'
        AND p_title = (SELECT p.name FROM public.profiles p WHERE p.id = auth.uid()))
    OR (p_kind IN ('profile', 'hourly', 'covrules', 'stations', 'area', 'archived', 'pubsnap',
                   'trackassign', 'trackstation', 'ojr', 'fcadj', 'avreview', 'prepcfg',
                   'csconfig', 'chandef', 'wage', 'laborbet', 'review', 'hiredoc', 'avreq')
        AND (public.my_rank() >= 3 OR public.has_grant('schedule')))
    OR (p_kind IN ('cltmpl', 'coract') AND public.my_rank() >= 2)
    OR (p_kind IN ('profile', 'avreq') AND p_title = public.my_roster_name());
$$;

COMMIT;

-- NOT COVERED: clock punches and checklist runs can still be written by any
-- member (a shared tablet punches for whoever is standing at it).
--
-- TO UNDO: drop every policy created above by name, then re-run the
-- di_private_read policy and can_write_day_item function from 004.
