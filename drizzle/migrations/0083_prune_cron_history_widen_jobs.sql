DO $$
DECLARE
  r record;
BEGIN
  FOR r IN
    SELECT jobid, jobname
    FROM cron.job
    WHERE jobname IN (
      'platform-health-monitor',
      'auto-reconcile-league-payments',
      'auction-auto-end-every-5min',
      'apply-scheduled-registration-closures'
    )
  LOOP
    PERFORM cron.alter_job(job_id := r.jobid, schedule := '*/15 * * * *');
  END LOOP;
END $$;

CREATE OR REPLACE FUNCTION public.prune_platform_logs()
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
BEGIN
  DELETE FROM public.dashboard_audit_log WHERE occurred_at < now() - interval '180 days';
  DELETE FROM public.site_visits WHERE created_at < now() - interval '180 days';
  DELETE FROM public.leaderboard_performance_log WHERE created_at < now() - interval '30 days';
  DELETE FROM cron.job_run_details WHERE start_time < now() - interval '7 days';
END;
$$;

REVOKE ALL ON FUNCTION public.prune_platform_logs() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.prune_platform_logs() TO service_role;

DELETE FROM cron.job_run_details
WHERE start_time < now() - interval '7 days';