-- REVIEWABLE DORMANT REGISTRATION ONLY. Does NOT activate the overnight engine.
-- Requires owner-approved protected signing run 47997107764, published signer commit bd0a41001e20133e9f1274b17ccbc6848ab29873.
-- First run this transaction with a final ROLLBACK for dry-run verification.
-- The ENABLED=FALSE database check is mandatory and must remain installed.
WITH input AS (
 SELECT '{"batchId":"0800","client":"mike","policy":{"additionalSpend":0,"productionAllowed":false,"stagingOnlyAfterTests":true,"stopOnUnverifiedFailure":true,"noLiveCustomerDataWrites":true,"autonomousExecutionRequired":true},"tasks":[{"position":1,"assignmentId":"8018","objective":"In Mike''s isolated private Cloudflare staging preview only, increase the colored callback queue group accent stripe from 3px to 5px. This is a small reversible visual pilot proving the autonomous executor can make one precise change without altering application logic or customer information.","acceptance":"After protected v3 owner approval and restricted durable registration, verify one exact CSS replacement only. Pass TypeScript and CRM tests, independently authenticate into Mike''s private staging dashboard and compare callback queue screenshots at widths 390, 820 and 1440 pixels. Confirm each .c1-queue-group has computed border-inline-start-width 5px and retains its original accent color; confirm no customer data edits, no public Netlify deployment, no extra spend, and save the matching GitHub run, browser evidence and Supabase durable receipt. Refuse launch or publication without all safety gates.","dependsOn":[],"execution":{"mode":"approved-edits","base":"61a05e351c739933f35bf91bd21533b20cedf89f","edits":[{"path":"src/admin/admin.css","before":"  border-inline-start: 3px solid var(--queue-accent);","after":"  border-inline-start: 5px solid var(--queue-accent);"}]}}]}'::jsonb AS manifest,
  '{"version":1,"revision":0,"batchId":"0800","manifestDigest":"940b7695ffa0d1ce3bc83b451035c8a34292b92d38e8889683dbee7309c705d7","approvalCommit":"bd0a41001e20133e9f1274b17ccbc6848ab29873","taskCount":1,"enabled":false,"productionAllowed":false,"additionalSpend":0,"liveCustomerWritesAllowed":false,"maxSpendCents":0,"spentCents":0,"maxAttemptsPerTask":3,"remainingOperations":10,"window":{"startsAt":"2026-12-08T06:00:00.000Z","endsAt":"2026-12-08T20:00:00.000Z"},"windowStart":1796709600000,"windowEnd":1796760000000,"tasks":[{"position":1,"assignmentId":"8018","dependencies":[],"status":"queued","attempts":0}]}'::jsonb AS checkpoint
), approved AS (
 SELECT manifest,checkpoint,
  encode(extensions.digest(manifest::text,'sha256'),'hex') AS digest
 FROM input
),eligible AS (
 SELECT a.* FROM approved a WHERE
  a.digest='940b7695ffa0d1ce3bc83b451035c8a34292b92d38e8889683dbee7309c705d7'
  AND a.manifest->>'batchId'='0800'
  AND a.manifest->>'client'='mike'
  AND a.manifest->'tasks'->0->>'assignmentId'='8018'
  AND a.manifest->'tasks'->0->'execution'->>'base'='61a05e351c739933f35bf91bd21533b20cedf89f'
  AND jsonb_array_length(a.manifest->'tasks')=1
  AND a.manifest->'policy'->>'additionalSpend'='0'
  AND a.manifest->'policy'->>'productionAllowed'='false'
  AND a.checkpoint->>'manifestDigest'=a.digest
  AND a.checkpoint->>'approvalCommit'='bd0a41001e20133e9f1274b17ccbc6848ab29873'
  AND a.checkpoint->>'enabled'='false'
  AND a.checkpoint->>'productionAllowed'='false'
  AND a.checkpoint->>'maxSpendCents'='0'
  AND now() < '2026-12-08T20:00:00Z'::timestamptz
  AND (SELECT pg_get_constraintdef(oid)='CHECK ((enabled = false))'
       FROM pg_constraint WHERE conname='overnight_checkpoints_enabled_check'
       AND conrelid='engine_v2.overnight_checkpoints'::regclass)
  AND NOT has_table_privilege('alpha_v2_runner','engine_v2.overnight_checkpoints','INSERT')
  AND NOT has_table_privilege('alpha_v2_runner','engine_v2.overnight_tasks','UPDATE')
  AND NOT EXISTS(SELECT 1 FROM engine_v2.dynamic_batches WHERE batch_id='0800')
  AND NOT EXISTS(SELECT 1 FROM engine_v2.approval_registry WHERE batch_id='0800')
  AND NOT EXISTS(SELECT 1 FROM engine_v2.overnight_checkpoints WHERE batch_id='0800')
  AND NOT EXISTS(SELECT 1 FROM engine_v2.overnight_tasks WHERE batch_id='0800')
), registration AS (
 INSERT INTO engine_v2.dynamic_batches(batch_id,manifest)
 SELECT '0800',manifest FROM eligible RETURNING batch_id
),approval AS (
 INSERT INTO engine_v2.approval_registry(batch_id,approval_commit)
 SELECT batch_id,'bd0a41001e20133e9f1274b17ccbc6848ab29873' FROM registration RETURNING batch_id
),checkpoint AS (
 INSERT INTO engine_v2.overnight_checkpoints
 (batch_id,manifest_digest,approval_commit,checkpoint,revision,enabled)
 SELECT a.batch_id,e.digest,'bd0a41001e20133e9f1274b17ccbc6848ab29873',e.checkpoint,0,false
 FROM approval a CROSS JOIN eligible e RETURNING batch_id,enabled
),task AS (
 INSERT INTO engine_v2.overnight_tasks
 (batch_id,task_position,assignment_id,dependencies,status,attempts)
 SELECT c.batch_id,1,'8018',ARRAY[]::integer[],'queued',0
 FROM checkpoint c WHERE c.enabled=false
 RETURNING batch_id,assignment_id,status
)
SELECT (SELECT count(*) FROM registration) AS registered_batches,
 (SELECT count(*) FROM approval) AS registered_approvals,
 (SELECT count(*) FROM checkpoint) AS disabled_checkpoints,
 (SELECT count(*) FROM task) AS queued_tasks,
 '940b7695ffa0d1ce3bc83b451035c8a34292b92d38e8889683dbee7309c705d7' AS expected_manifest_digest,
 false AS activation_enabled;
