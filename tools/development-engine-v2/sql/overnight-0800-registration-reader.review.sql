-- REVIEW ONLY. Do not apply as a migration until independent runner approval.
-- A narrowly scoped read-only registration proof for the protected overnight runner.
-- No activation, task claims, credentials, leases or customer information.
CREATE OR REPLACE FUNCTION engine_v2.overnight_read_registration(p_batch text)
RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path TO 'pg_catalog'
AS $registration$
 SELECT jsonb_build_object(
  'batchId',c.batch_id,
  'manifestDigest',c.manifest_digest,
  'approvalCommit',c.approval_commit,
  'registrationVerified',true,
  'taskCount',1,
  'firstAssignmentId',8018,
  'sourceCommit','61a05e351c739933f35bf91bd21533b20cedf89f',
  'sourceRef','preview/cloudflare',
  'allowedPaths',jsonb_build_array('src/admin/admin.css')
 )
 FROM engine_v2.overnight_checkpoints c
 JOIN engine_v2.approval_registry a ON a.batch_id=c.batch_id
 JOIN engine_v2.dynamic_batches b ON b.batch_id=c.batch_id
 JOIN engine_v2.overnight_tasks t ON t.batch_id=c.batch_id
 WHERE p_batch='0800' AND c.batch_id=p_batch
  AND a.approval_commit=c.approval_commit
  AND c.approval_commit='bd0a41001e20133e9f1274b17ccbc6848ab29873'
  AND c.manifest_digest='940b7695ffa0d1ce3bc83b451035c8a34292b92d38e8889683dbee7309c705d7'
  AND c.checkpoint->>'manifestDigest'=c.manifest_digest
  AND c.checkpoint->>'approvalCommit'=c.approval_commit
  AND c.checkpoint->>'productionAllowed'='false'
  AND c.checkpoint->>'maxSpendCents'='0'
  AND encode(extensions.digest(b.manifest::text,'sha256'),'hex')=c.manifest_digest
  AND b.manifest->>'batchId'='0800'
  AND b.manifest->>'client'='mike'
  AND b.manifest->'policy'->>'productionAllowed'='false'
  AND b.manifest->'policy'->>'additionalSpend'='0'
  AND jsonb_array_length(b.manifest->'tasks')=1
  AND b.manifest->'tasks'->0->>'assignmentId'='8018'
  AND b.manifest->'tasks'->0->'execution'->>'mode'='approved-edits'
  AND b.manifest->'tasks'->0->'execution'->>'base'='61a05e351c739933f35bf91bd21533b20cedf89f'
  AND jsonb_array_length(b.manifest->'tasks'->0->'execution'->'edits')=1
  AND b.manifest->'tasks'->0->'execution'->'edits'->0->>'path'='src/admin/admin.css'
  AND t.task_position=1 AND t.assignment_id='8018'
 LIMIT 1;
$registration$;
REVOKE ALL ON FUNCTION engine_v2.overnight_read_registration(text)
 FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION engine_v2.overnight_read_registration(text)
 TO alpha_v2_runner;
