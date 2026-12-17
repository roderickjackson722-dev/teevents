DO $$
DECLARE
  table_name text;
BEGIN
  FOREACH table_name IN ARRAY ARRAY[
    'admin_demo_events',
    'archived_tournaments',
    'branding_audit_log',
    'demo_access',
    'demo_conversion_discounts',
    'demo_conversion_log',
    'early_signups',
    'enterprise_email_blasts',
    'enterprise_invoices',
    'facility_bookings',
    'feature_addon_requests',
    'leaderboard_performance_log',
    'link_check_logs',
    'payment_routing_logs',
    'payment_routing_verification_findings',
    'public_events',
    'registration_checkout_holds',
    'stripe_session_fulfillments',
    'sms_logs',
    'test_participants',
    'test_scores',
    'tournament_clicks',
    'tournament_flat_rate_log'
  ] LOOP
    EXECUTE format('DROP POLICY IF EXISTS "Tournament admins manage event rows" ON public.%I', table_name);
  END LOOP;
END;
$$;

DROP POLICY IF EXISTS "Tournament admins manage event rows" ON public.platform_transactions;
CREATE POLICY "Tournament admins read event transactions"
ON public.platform_transactions FOR SELECT TO authenticated
USING (public.has_tournament_role((select auth.uid()), tournament_id, ARRAY['organizer', 'admin']));

DROP POLICY IF EXISTS "Tournament admins manage event rows" ON public.email_send_log;
CREATE POLICY "Tournament admins read event email log"
ON public.email_send_log FOR SELECT TO authenticated
USING (public.has_tournament_role((select auth.uid()), tournament_id, ARRAY['organizer', 'admin']));

DO $$
DECLARE
  table_name text;
BEGIN
  FOREACH table_name IN ARRAY ARRAY[
    'score_cards',
    'score_edits',
    'score_group_scorers',
    'score_hole_events',
    'score_hole_status',
    'score_round_status',
    'scorecard_submissions',
    'tournament_team_score_history'
  ] LOOP
    EXECUTE format('DROP POLICY IF EXISTS "Tournament admins manage event rows" ON public.%I', table_name);
    EXECUTE format(
      'CREATE POLICY "Tournament admins read score verification" ON public.%I FOR SELECT TO authenticated USING (public.has_tournament_role((select auth.uid()), tournament_id, ARRAY[''organizer'', ''admin'']))',
      table_name
    );
  END LOOP;
END;
$$;
