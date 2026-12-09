-- Stores the independent evidence already checked by the private Workflow.
-- Restricted to the exact pilot and current lease, preserving the activation lock.
CREATE OR REPLACE FUNCTION engine_v2.overnight_finish_verified_0800(
 p_digest text,p_revision bigint,p_lease uuid,p_receipt jsonb
) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'pg_catalog'
AS $finish$
DECLARE cp engine_v2.overnight_checkpoints%rowtype;
DECLARE candidate engine_v2.overnight_tasks%rowtype;
BEGIN
 IF p_digest IS DISTINCT FROM '940b7695ffa0d1ce3bc83b451035c8a34292b92d38e8889683dbee7309c705d7'
   OR p_revision IS NULL OR p_revision < 1 OR p_lease IS NULL
   OR NOT coalesce(jsonb_typeof(p_receipt)='object'
      AND (SELECT count(*) FROM jsonb_object_keys(p_receipt))=10
      AND p_receipt->'verified'='true'::jsonb
      AND p_receipt->>'assignmentId'='8018'
      AND p_receipt->>'sourceCommit'='61a05e351c739933f35bf91bd21533b20cedf89f'
      AND p_receipt->>'digest' ~ '^[a-f0-9]{64}$'
      AND p_receipt->>'candidateSha' ~ '^[a-f0-9]{40}$'
      AND p_receipt->>'stagingCommit' ~ '^[a-f0-9]{40}$'
      AND p_receipt->>'stagingCommit' <> p_receipt->>'sourceCommit'
      AND p_receipt->>'stagingVersion' ~ '^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$'
      AND p_receipt->>'authenticatedEvidenceDigest' ~ '^[a-f0-9]{64}$'
      AND jsonb_typeof(p_receipt->'browserRunId')='number'
      AND p_receipt->>'browserRunId' ~ '^[1-9][0-9]{0,15}$'
      AND jsonb_typeof(p_receipt->'stagingRunId')='number'
      AND p_receipt->>'stagingRunId' ~ '^[1-9][0-9]{0,15}$',false)
 THEN RAISE EXCEPTION 'Overnight verified receipt outside scope'; END IF;
 SELECT * INTO cp FROM engine_v2.overnight_checkpoints c WHERE c.batch_id='0800' FOR UPDATE;
 IF NOT FOUND OR cp.enabled IS DISTINCT FROM true OR cp.revision <> p_revision
   OR cp.manifest_digest <> p_digest
   OR cp.approval_commit <> 'bd0a41001e20133e9f1274b17ccbc6848ab29873'
   OR engine_v2.overnight_read_registration('0800') IS NULL
   OR NOT coalesce(cp.checkpoint->>'enabled'='true'
     AND cp.checkpoint->>'productionAllowed'='false'
     AND cp.checkpoint->>'liveCustomerWritesAllowed'='false'
     AND cp.checkpoint->>'maxSpendCents'='0'
     AND cp.checkpoint->'tasks'->0->>'assignmentId'='8018'
     AND cp.checkpoint->'tasks'->0->>'status'='running'
     AND cp.checkpoint->'tasks'->0->>'lease'=p_lease::text,false)
   OR clock_timestamp() < '2026-12-08T06:00:00Z'::timestamptz
   OR clock_timestamp() >= '2026-12-08T20:00:00Z'::timestamptz
 THEN RAISE EXCEPTION 'Overnight completion checkpoint is unavailable'; END IF;
 SELECT * INTO candidate FROM engine_v2.overnight_tasks t
   WHERE t.batch_id='0800' AND t.task_position=1 FOR UPDATE;
 IF NOT FOUND OR candidate.assignment_id<>'8018' OR candidate.status<>'running'
   OR candidate.lease IS DISTINCT FROM p_lease
 THEN RAISE EXCEPTION 'Overnight completion lease is unavailable'; END IF;
 UPDATE engine_v2.overnight_tasks SET status='verified',receipt=p_receipt,lease=NULL
   WHERE batch_id='0800' AND task_position=1;
 UPDATE engine_v2.overnight_checkpoints
 SET revision=cp.revision+1,updated_at=now(),
  checkpoint=jsonb_set(jsonb_set(cp.checkpoint,'{revision}',to_jsonb(cp.revision+1),false),
   '{tasks,0}',((cp.checkpoint->'tasks'->0)-'lease') ||
      jsonb_build_object('status','verified','receipt',p_receipt),false)
 WHERE batch_id='0800';
 RETURN jsonb_build_object('status','verified','assignmentId','8018',
  'digest',p_receipt->>'digest','revision',cp.revision+1,'leased',false);
END;
$finish$;
REVOKE ALL ON FUNCTION engine_v2.overnight_finish_verified_0800(text,bigint,uuid,jsonb)
 FROM PUBLIC,anon,authenticated,service_role,alpha_v2_standing_provisioner;
GRANT EXECUTE ON FUNCTION engine_v2.overnight_finish_verified_0800(text,bigint,uuid,jsonb)
 TO alpha_v2_runner;
