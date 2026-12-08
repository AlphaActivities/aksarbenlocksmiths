-- Read-only owner review of Mike's exact 0800 / 8018 staging pilot.
-- No signing, registration, privileged database writes or activation.
-- A green SQL audit is NOT evidence that an Ed25519 grant was signed.
WITH evidence AS (
 SELECT
  EXISTS(SELECT 1 FROM engine_v2.dynamic_batches b
         WHERE b.batch_id='0800' AND b.manifest->>'client'='mike') AS batch_registered,
  EXISTS(SELECT 1 FROM engine_v2.approval_registry a
         WHERE a.batch_id='0800'
           AND a.approval_commit ~ '^[a-f0-9]{40}$') AS registry_signed_commit,
  EXISTS(SELECT 1 FROM engine_v2.overnight_checkpoints c
         WHERE c.batch_id='0800' AND c.enabled=true
           AND c.checkpoint->>'batchId'='0800'
           AND c.checkpoint->>'manifestDigest'=c.manifest_digest
           AND c.checkpoint->>'approvalCommit'=c.approval_commit
           AND c.checkpoint->>'productionAllowed'='false'
           AND c.checkpoint->>'maxSpendCents'='0') AS enabled_checkpoint,
  EXISTS(SELECT 1 FROM engine_v2.overnight_tasks t
         WHERE t.batch_id='0800' AND t.task_position=1
           AND t.assignment_id='8018' AND t.status='queued'
           AND t.attempts=0 AND t.receipt IS NULL) AS exact_queued_assignment,
  (SELECT pg_get_constraintdef(oid) FROM pg_constraint
   WHERE conname='overnight_checkpoints_enabled_check'
     AND conrelid='engine_v2.overnight_checkpoints'::regclass) AS checkpoint_lock,
  has_table_privilege('alpha_v2_runner',
   'engine_v2.overnight_checkpoints','INSERT') AS runner_direct_checkpoint_write,
  has_table_privilege('alpha_v2_runner',
   'engine_v2.overnight_tasks','UPDATE') AS runner_direct_task_write,
  has_function_privilege('alpha_v2_runner',
   'engine_v2.overnight_claim_expected(text,text,bigint,integer,text,text)',
   'EXECUTE') AS runner_restricted_claim_enabled,
  (SELECT count(*) FROM engine_v2.dynamic_batches b
   WHERE b.batch_id ~ '^9[0-9]{2}$'
     AND b.batch_id::integer BETWEEN 900 AND 917) AS preserved_lab_tests
)
SELECT batch_registered,registry_signed_commit,enabled_checkpoint,
 exact_queued_assignment,checkpoint_lock,
 runner_direct_checkpoint_write,runner_direct_task_write,
 runner_restricted_claim_enabled,preserved_lab_tests,
 CASE
  WHEN runner_direct_checkpoint_write OR runner_direct_task_write
   THEN 'BLOCKED_UNSAFE_DIRECT_WRITE'
  WHEN checkpoint_lock IS DISTINCT FROM 'CHECK ((enabled = false))'
   AND (NOT enabled_checkpoint OR NOT exact_queued_assignment)
   THEN 'BLOCKED_UNEXPECTED_ACTIVATION'
  WHEN NOT batch_registered OR NOT registry_signed_commit
   THEN 'BLOCKED_UNSIGNED_OR_UNREGISTERED'
  WHEN NOT enabled_checkpoint OR NOT exact_queued_assignment
   THEN 'BLOCKED_PROTECTED_ACTIVATION'
  WHEN NOT runner_restricted_claim_enabled
   THEN 'BLOCKED_RESTRICTED_ROLE'
  ELSE 'DB_ONLY_READY_INDEPENDENT_SIGNER_AND_CLOUDFLARE_REQUIRED'
 END AS database_review_status
FROM evidence;
