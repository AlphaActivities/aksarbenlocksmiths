-- Mike 8018 overnight status projection for the existing authenticated Command Center.
-- No customer data, secrets, leases, editable records or execution permissions.
-- Unlike the existing status RPC this new function does not change any older payloads.
-- SECURITY DEFINER follows the already deployed owner gate, with empty search_path.
CREATE OR REPLACE FUNCTION public.alpha_v2_overnight_owner_status()
RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER
SET search_path TO ''
AS $owner$
 SELECT CASE WHEN (SELECT auth.uid()) IS NULL OR NOT EXISTS (
   SELECT 1 FROM engine_v2.command_center_owners o
   WHERE o.user_id=(SELECT auth.uid())
 ) THEN NULL ELSE COALESCE((
   SELECT jsonb_build_object(
     'version',1,
     'batchId',s.batch_id,
     'state',CASE WHEN s.enabled THEN 'registered' ELSE 'disabled' END,
     'revision',s.revision,
     'total',s.total_tasks,
     'queued',s.queued_tasks,
     'running',s.running_tasks,
     'verified',s.verified_tasks,
     'retryable',s.retryable_tasks,
     'blocked',s.blocked_tasks,
     'productionAllowed',false,
     'additionalSpendCents',0,
     'updatedAt',to_char(s.updated_at AT TIME ZONE 'UTC',
       'YYYY-MM-DD"T"HH24:MI:SS"Z"')
   ) FROM engine_v2.overnight_status_summary('0800') s
 ), jsonb_build_object('version',1,'batchId','0800','state','not-registered',
    'total',0,'verified',0,'productionAllowed',false,
    'additionalSpendCents',0)) END;
$owner$;
REVOKE ALL ON FUNCTION public.alpha_v2_overnight_owner_status() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.alpha_v2_overnight_owner_status() TO authenticated;
