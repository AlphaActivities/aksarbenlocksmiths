-- REVIEW ONLY: DO NOT APPLY BEFORE PROTECTED CLOUDFLARE RUNNER ACCEPTANCE.
-- This is a narrow future migration, NOT the activation command.
-- Exact signed authorization: signer main commit bd0a41001e20133e9f1274b17ccbc6848ab29873.
-- Signer grant: Mike batch 0800, assignment 8018, private staging, $0.
-- Preserves default enabled=false. Does not enable a single row.
-- Must be independently reviewed again if the grant's 2026-12-08 20:00Z window expires.
BEGIN;
SET LOCAL lock_timeout = '5s';
DO $guard$
DECLARE existing_lock text;
BEGIN
 SELECT pg_get_constraintdef(oid) INTO existing_lock
 FROM pg_constraint
 WHERE conname='overnight_checkpoints_enabled_check'
 AND conrelid='engine_v2.overnight_checkpoints'::regclass;
 IF existing_lock IS DISTINCT FROM 'CHECK ((enabled = false))' THEN
  RAISE EXCEPTION 'Previous immutable activation lock is missing or changed';
 END IF;
 IF clock_timestamp() >= '2026-12-08T20:00:00Z'::timestamptz THEN
  RAISE EXCEPTION 'Signed staging window expired, require new owner approval';
 END IF;
 IF NOT EXISTS (
  SELECT 1 FROM engine_v2.overnight_checkpoints c
  JOIN engine_v2.approval_registry a USING(batch_id)
  JOIN engine_v2.dynamic_batches b USING(batch_id)
  JOIN engine_v2.overnight_tasks t USING(batch_id)
  WHERE c.batch_id='0800' AND c.enabled=false
  AND c.revision=0 AND c.manifest_digest='940b7695ffa0d1ce3bc83b451035c8a34292b92d38e8889683dbee7309c705d7'
  AND c.approval_commit='bd0a41001e20133e9f1274b17ccbc6848ab29873'
  AND a.approval_commit=c.approval_commit
  AND encode(extensions.digest(b.manifest::text,'sha256'),'hex')=c.manifest_digest
  AND b.manifest->>'client'='mike'
  AND t.task_position=1 AND t.assignment_id='8018'
  AND t.status='queued' AND t.attempts=0 AND t.receipt IS NULL
  AND c.checkpoint->>'enabled'='false'
  AND c.checkpoint->>'productionAllowed'='false'
  AND c.checkpoint->>'maxSpendCents'='0'
 ) THEN
  RAISE EXCEPTION 'Exact signed and still dormant registration is unavailable';
 END IF;
 IF has_table_privilege('alpha_v2_runner','engine_v2.overnight_checkpoints','UPDATE')
 OR has_table_privilege('alpha_v2_runner','engine_v2.overnight_tasks','UPDATE') THEN
  RAISE EXCEPTION 'Restricted runner role has unsafe direct write privileges';
 END IF;
END;
$guard$;
ALTER TABLE engine_v2.overnight_checkpoints
 DROP CONSTRAINT overnight_checkpoints_enabled_check;
ALTER TABLE engine_v2.overnight_checkpoints
 ADD CONSTRAINT overnight_checkpoints_enabled_check
 CHECK (
  enabled=false OR (
   batch_id='0800'
   AND approval_commit='bd0a41001e20133e9f1274b17ccbc6848ab29873'
   AND manifest_digest='940b7695ffa0d1ce3bc83b451035c8a34292b92d38e8889683dbee7309c705d7'
   AND checkpoint->>'batchId'='0800'
   AND checkpoint->>'manifestDigest'=manifest_digest
   AND checkpoint->>'approvalCommit'=approval_commit
   AND checkpoint->>'enabled'='true'
   AND checkpoint->>'productionAllowed'='false'
   AND checkpoint->>'maxSpendCents'='0'
   AND checkpoint->>'taskCount'='1'
   AND checkpoint->'tasks'->0->>'assignmentId'='8018'
   AND checkpoint->'window'->>'startsAt'='2026-12-08T06:00:00.000Z'
   AND checkpoint->'window'->>'endsAt'='2026-12-08T20:00:00.000Z'
  )
 ) NOT VALID;
ALTER TABLE engine_v2.overnight_checkpoints
 VALIDATE CONSTRAINT overnight_checkpoints_enabled_check;
COMMIT;
-- The row remains disabled after this migration.
