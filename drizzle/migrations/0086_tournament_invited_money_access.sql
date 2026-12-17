CREATE OR REPLACE FUNCTION public.has_org_tournament_money_access(_user_id uuid, _organization_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.tournament_roles tr
    JOIN public.tournaments t ON t.id = tr.tournament_id
    WHERE tr.user_id = _user_id
      AND tr.is_active = true
      AND tr.role IN ('organizer', 'admin', 'finance')
      AND t.organization_id = _organization_id
  );
$$;

REVOKE ALL ON FUNCTION public.has_org_tournament_money_access(uuid, uuid) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.has_org_tournament_money_access(uuid, uuid) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.get_tournament_team_organization(_tournament_id uuid)
RETURNS TABLE (
  id uuid,
  name text,
  dashboard_name text,
  plan text,
  feature_overrides jsonb,
  fee_override numeric,
  pricing_model text,
  enterprise_settings jsonb,
  enterprise_subscription_status text,
  enterprise_subscription_renews_at timestamptz,
  payout_method text
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT o.id, o.name, o.dashboard_name, o.plan, o.feature_overrides, o.fee_override,
    o.pricing_model, o.enterprise_settings, o.enterprise_subscription_status,
    o.enterprise_subscription_renews_at, o.payout_method
  FROM public.organizations o
  JOIN public.tournaments t ON t.organization_id = o.id
  WHERE t.id = _tournament_id
    AND public.has_tournament_role((select auth.uid()), t.id);
$$;

REVOKE ALL ON FUNCTION public.get_tournament_team_organization(uuid) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.get_tournament_team_organization(uuid) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.set_tournament_team_payout_method(_tournament_id uuid, _method text)
RETURNS void
LANGUAGE plpgsql
VOLATILE
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF _method <> 'stripe' THEN
    RAISE EXCEPTION 'Unsupported payout method';
  END IF;
  IF NOT public.has_tournament_role((select auth.uid()), _tournament_id, ARRAY['organizer', 'admin', 'finance']) THEN
    RAISE EXCEPTION 'Not allowed';
  END IF;
  UPDATE public.organizations o
  SET payout_method = _method
  FROM public.tournaments t
  WHERE t.id = _tournament_id
    AND t.organization_id = o.id;
END;
$$;

REVOKE ALL ON FUNCTION public.set_tournament_team_payout_method(uuid, text) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.set_tournament_team_payout_method(uuid, text) TO authenticated, service_role;

CREATE POLICY "Tournament money users manage payout methods"
ON public.organization_payout_methods FOR ALL TO authenticated
USING (public.has_org_tournament_money_access((select auth.uid()), organization_id))
WITH CHECK (public.has_org_tournament_money_access((select auth.uid()), organization_id));

CREATE POLICY "Tournament money users read payout audit"
ON public.payout_audit_log FOR SELECT TO authenticated
USING (public.has_org_tournament_money_access((select auth.uid()), organization_id));
CREATE POLICY "Tournament money users add payout audit"
ON public.payout_audit_log FOR INSERT TO authenticated
WITH CHECK (public.has_org_tournament_money_access((select auth.uid()), organization_id));

CREATE POLICY "Tournament money users read activity"
ON public.activity_logs FOR SELECT TO authenticated
USING (public.has_org_tournament_money_access((select auth.uid()), organization_id));
CREATE POLICY "Tournament money users add activity"
ON public.activity_logs FOR INSERT TO authenticated
WITH CHECK (public.has_org_tournament_money_access((select auth.uid()), organization_id));

CREATE POLICY "Tournament money users notify TeeVents admin"
ON public.admin_notifications FOR INSERT TO authenticated
WITH CHECK (public.has_org_tournament_money_access((select auth.uid()), organization_id));

-- Tournament Admin receives full event-scoped dashboard access, never TeeVents admin access.
DO $$
DECLARE
  r record;
BEGIN
  FOR r IN
    SELECT c.table_name
    FROM information_schema.columns c
    JOIN information_schema.tables tb ON tb.table_schema = c.table_schema AND tb.table_name = c.table_name
    WHERE c.table_schema = 'public'
      AND c.column_name = 'tournament_id'
      AND c.table_name <> 'tournaments'
      AND tb.table_type = 'BASE TABLE'
  LOOP
    EXECUTE format('GRANT SELECT, INSERT, UPDATE, DELETE ON public.%I TO authenticated', r.table_name);
    EXECUTE format(
      'CREATE POLICY "Tournament admins manage event rows" ON public.%I FOR ALL TO authenticated USING (public.has_tournament_role((select auth.uid()), tournament_id, ARRAY[''organizer'', ''admin''])) WITH CHECK (public.has_tournament_role((select auth.uid()), tournament_id, ARRAY[''organizer'', ''admin'']))',
      r.table_name
    );
  END LOOP;
END;
$$;

-- Finance reads only the event data used by Transactions and Reports.
DO $$
DECLARE
  table_name text;
BEGIN
  FOREACH table_name IN ARRAY ARRAY[
    'platform_transactions',
    'tournament_registrations',
    'tournament_registration_fields',
    'tournament_registration_tiers',
    'sponsor_registrations',
    'sponsorship_tiers',
    'vendor_registrations',
    'side_event_tickets',
    'tournament_donations',
    'tournament_sponsors'
  ] LOOP
    EXECUTE format('GRANT SELECT ON public.%I TO authenticated', table_name);
    EXECUTE format(
      'CREATE POLICY "Finance team reads event money rows" ON public.%I FOR SELECT TO authenticated USING (public.has_tournament_role((select auth.uid()), tournament_id, ARRAY[''finance'']))',
      table_name
    );
  END LOOP;
END;
$$;

CREATE POLICY "Finance team manages refund requests"
ON public.tournament_refund_requests FOR ALL TO authenticated
USING (public.has_tournament_role((select auth.uid()), tournament_id, ARRAY['finance']))
WITH CHECK (public.has_tournament_role((select auth.uid()), tournament_id, ARRAY['finance']));

CREATE POLICY "Finance team manages tournament budgets"
ON public.tournament_budgets FOR ALL TO authenticated
USING (public.has_tournament_role((select auth.uid()), tournament_id, ARRAY['finance']))
WITH CHECK (public.has_tournament_role((select auth.uid()), tournament_id, ARRAY['finance']));

-- Budget child rows inherit the assigned tournament through their parent budget.
DO $$
DECLARE
  table_name text;
BEGIN
  FOREACH table_name IN ARRAY ARRAY['budget_estimates', 'budget_expenses', 'budget_income'] LOOP
    EXECUTE format('GRANT SELECT, INSERT, UPDATE, DELETE ON public.%I TO authenticated', table_name);
    EXECUTE format(
      'CREATE POLICY "Tournament admins manage budget children" ON public.%I FOR ALL TO authenticated USING (EXISTS (SELECT 1 FROM public.tournament_budgets b WHERE b.id = budget_id AND public.has_tournament_role((select auth.uid()), b.tournament_id, ARRAY[''organizer'', ''admin'']))) WITH CHECK (EXISTS (SELECT 1 FROM public.tournament_budgets b WHERE b.id = budget_id AND public.has_tournament_role((select auth.uid()), b.tournament_id, ARRAY[''organizer'', ''admin''])))',
      table_name
    );
    EXECUTE format(
      'CREATE POLICY "Finance team manages budget children" ON public.%I FOR ALL TO authenticated USING (EXISTS (SELECT 1 FROM public.tournament_budgets b WHERE b.id = budget_id AND public.has_tournament_role((select auth.uid()), b.tournament_id, ARRAY[''finance'']))) WITH CHECK (EXISTS (SELECT 1 FROM public.tournament_budgets b WHERE b.id = budget_id AND public.has_tournament_role((select auth.uid()), b.tournament_id, ARRAY[''finance''])))',
      table_name
    );
  END LOOP;
END;
$$;

GRANT SELECT, INSERT, UPDATE, DELETE ON public.tournament_registration_addon_purchases TO authenticated;
CREATE POLICY "Tournament admins manage registration addon purchases"
ON public.tournament_registration_addon_purchases FOR ALL TO authenticated
USING (EXISTS (
  SELECT 1 FROM public.tournament_registrations r
  WHERE r.id = registration_id
    AND public.has_tournament_role((select auth.uid()), r.tournament_id, ARRAY['organizer', 'admin'])
))
WITH CHECK (EXISTS (
  SELECT 1 FROM public.tournament_registrations r
  WHERE r.id = registration_id
    AND public.has_tournament_role((select auth.uid()), r.tournament_id, ARRAY['organizer', 'admin'])
));
CREATE POLICY "Finance team reads registration addon purchases"
ON public.tournament_registration_addon_purchases FOR SELECT TO authenticated
USING (EXISTS (
  SELECT 1 FROM public.tournament_registrations r
  WHERE r.id = registration_id
    AND public.has_tournament_role((select auth.uid()), r.tournament_id, ARRAY['finance'])
));

CREATE INDEX IF NOT EXISTS idx_tournament_roles_user_event_active ON public.tournament_roles (user_id, tournament_id, is_active);
