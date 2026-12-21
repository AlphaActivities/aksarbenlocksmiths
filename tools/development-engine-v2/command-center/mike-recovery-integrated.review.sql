-- Consolidated review candidate; supersedes individual recovery review fragments.
-- Requires existing Mike runtime schema. No new EXECUTE grants. Not a live migration.
BEGIN;
-- Review only. Apply only after independent migration and capability review.

CREATE TABLE engine_v2.mike_evidence_recovery_claims (
 assignment_id text PRIMARY KEY REFERENCES engine_v2.command_center_8019_execution(assignment_id) CHECK (assignment_id = '8019'),
 original_instance_id text NOT NULL,
 original_manifest_digest text NOT NULL CHECK (original_manifest_digest ~ '^[a-f0-9]{64}$'),
 replacement_instance_id text NOT NULL UNIQUE,
 recovery_grant_digest text NOT NULL CHECK (recovery_grant_digest ~ '^[a-f0-9]{64}$'),
 replacement_lease uuid NOT NULL UNIQUE DEFAULT pg_catalog.gen_random_uuid(),
 state text NOT NULL DEFAULT 'claimed' CHECK (state IN ('claimed','launched','completed')),
 created_at timestamptz NOT NULL DEFAULT pg_catalog.now()
);
ALTER TABLE engine_v2.mike_evidence_recovery_claims ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON engine_v2.mike_evidence_recovery_claims FROM PUBLIC, anon, authenticated, alpha_v2_mike_registrar_hd, alpha_v2_mike_finisher_hd;

-- The existing original finisher must acquire this same row lock and
-- reject a recovery claim before inserting a receipt.
CREATE FUNCTION engine_v2.command_center_claim_mike_recovery(
 target_assignment text, original_instance text, original_manifest text,
 verified_grant_digest text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'pg_catalog'
AS $claim$
DECLARE saved engine_v2.mike_evidence_recovery_claims%ROWTYPE;
BEGIN
 IF current_setting('transaction_isolation') <> 'read committed' THEN RAISE EXCEPTION 'Recovery requires read committed'; END IF;
 IF target_assignment IS DISTINCT FROM '8019' OR verified_grant_digest IS NULL
 OR verified_grant_digest !~ '^[a-f0-9]{64}$' THEN
  RAISE EXCEPTION 'Invalid recovery identity';
 END IF;
 PERFORM 1 FROM engine_v2.command_center_8019_execution
 WHERE assignment_id = target_assignment AND instance_id = original_instance
 AND manifest_digest = original_manifest FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Original execution missing'; END IF;
 IF EXISTS (SELECT 1 FROM engine_v2.command_center_8019_completion WHERE assignment_id = target_assignment)
 THEN RAISE EXCEPTION 'Already completed'; END IF;
 INSERT INTO engine_v2.mike_evidence_recovery_claims
 (assignment_id, original_instance_id, original_manifest_digest, replacement_instance_id, recovery_grant_digest)
 VALUES (target_assignment, original_instance, original_manifest,
 'alpha-v2-recovery-8019-' || verified_grant_digest, verified_grant_digest)
 ON CONFLICT (assignment_id) DO NOTHING;
 SELECT * INTO STRICT saved FROM engine_v2.mike_evidence_recovery_claims WHERE assignment_id = target_assignment;
 IF saved.original_instance_id IS DISTINCT FROM original_instance OR
 saved.original_manifest_digest IS DISTINCT FROM original_manifest OR
 saved.recovery_grant_digest IS DISTINCT FROM verified_grant_digest THEN
 RAISE EXCEPTION 'Conflicting recovery claim';
 END IF;
 RETURN pg_catalog.jsonb_build_object('assignmentId',saved.assignment_id,
 'instanceId',saved.replacement_instance_id,'state',saved.state,'lease',saved.replacement_lease);
END
$claim$;
REVOKE ALL ON FUNCTION engine_v2.command_center_claim_mike_recovery(text,text,text,text) FROM PUBLIC, anon, authenticated, alpha_v2_mike_registrar_hd, alpha_v2_mike_finisher_hd;
-- Deliberately no EXECUTE grant until the original finisher guard,
-- verified authorization adapter and replacement completion are reviewed.

CREATE OR REPLACE FUNCTION engine_v2.command_center_finish_mike_evidence(target_assignment text, digest text, object_key text, expected_manifest text, expected_lease uuid)
RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'pg_catalog'
AS $finish$
DECLARE
 saved engine_v2.command_center_8019_completion%ROWTYPE;
BEGIN
 IF current_setting('transaction_isolation') <> 'read committed' THEN RAISE EXCEPTION 'Read committed required'; END IF;
 PERFORM 1 FROM engine_v2.command_center_8019_execution
 WHERE assignment_id = target_assignment AND manifest_digest = expected_manifest AND lease = expected_lease
 FOR UPDATE;
 IF NOT FOUND THEN
  RAISE EXCEPTION 'Mike execution lease or manifest differs';
 END IF;

 IF EXISTS (SELECT 1 FROM engine_v2.mike_evidence_recovery_claims WHERE assignment_id = target_assignment) THEN RAISE EXCEPTION 'Recovery owns completion'; END IF;
 INSERT INTO engine_v2.command_center_8019_completion
  (assignment_id, visual_evidence_digest, receipt_key)
 VALUES (target_assignment, digest, object_key)
 ON CONFLICT (assignment_id) DO NOTHING;

 SELECT * INTO STRICT saved
 FROM engine_v2.command_center_8019_completion WHERE assignment_id = target_assignment;
 IF saved.visual_evidence_digest IS DISTINCT FROM digest
 OR saved.receipt_key IS DISTINCT FROM object_key THEN
  RAISE EXCEPTION 'Conflicting Mike assignment receipt';
 END IF;
 RETURN pg_catalog.jsonb_build_object(
  'assignmentId', saved.assignment_id, 'status', 'verified',
  'visualEvidenceDigest', saved.visual_evidence_digest, 'completedAt', saved.completed_at);
END
$finish$;
REVOKE ALL ON FUNCTION engine_v2.command_center_finish_mike_evidence(text, text, text, text, uuid)
 FROM PUBLIC, anon, authenticated;


-- Review only. Provider identity and active authorization must be independently verified by caller.

CREATE FUNCTION engine_v2.command_center_confirm_mike_recovery_launch(
 target_assignment text, replacement_instance text, expected_grant text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'pg_catalog'
AS $launch$
DECLARE saved engine_v2.mike_evidence_recovery_claims%ROWTYPE;
BEGIN
 IF current_setting('transaction_isolation') <> 'read committed' THEN RAISE EXCEPTION 'Read committed required'; END IF;
 IF target_assignment IS DISTINCT FROM '8019' OR replacement_instance IS NULL OR expected_grant IS NULL THEN
 RAISE EXCEPTION 'Invalid launch identity'; END IF;
 PERFORM 1 FROM engine_v2.command_center_8019_execution WHERE assignment_id = target_assignment FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Original execution missing'; END IF;
 SELECT * INTO STRICT saved FROM engine_v2.mike_evidence_recovery_claims WHERE assignment_id = target_assignment FOR UPDATE;
 IF saved.replacement_instance_id IS DISTINCT FROM replacement_instance OR saved.recovery_grant_digest IS DISTINCT FROM expected_grant THEN
 RAISE EXCEPTION 'Conflicting launch identity'; END IF;
 IF saved.launch_intent_at IS NULL THEN RAISE EXCEPTION 'Launch permit missing'; END IF;
 IF saved.state = 'claimed' THEN
 UPDATE engine_v2.mike_evidence_recovery_claims SET state = 'launched' WHERE assignment_id = target_assignment RETURNING * INTO saved;
 END IF;
 RETURN pg_catalog.jsonb_build_object('assignmentId',saved.assignment_id,'instanceId',saved.replacement_instance_id,'state',saved.state);
END
$launch$;
REVOKE ALL ON FUNCTION engine_v2.command_center_confirm_mike_recovery_launch(text,text,text) FROM PUBLIC, anon, authenticated, alpha_v2_mike_registrar_hd, alpha_v2_mike_finisher_hd;
-- No execution grants before independent review and provider reconciliation integration.

-- Review only. Requires recovery capabilities and original finisher guard.

CREATE FUNCTION engine_v2.command_center_finish_mike_recovery(
 target_assignment text, replacement_instance text, expected_grant text,
 expected_lease uuid, digest text, object_key text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'pg_catalog'
AS $finish$
DECLARE claim engine_v2.mike_evidence_recovery_claims%ROWTYPE;
DECLARE saved engine_v2.command_center_8019_completion%ROWTYPE;
BEGIN
 IF current_setting('transaction_isolation') <> 'read committed' THEN RAISE EXCEPTION 'Read committed required'; END IF;
 IF target_assignment IS DISTINCT FROM '8019' OR digest IS NULL OR digest !~ '^[a-f0-9]{64}$' OR object_key IS DISTINCT FROM 'alpha-v2/private-evidence/8019/receipt.json' THEN
 RAISE EXCEPTION 'Invalid recovery receipt'; END IF;
 PERFORM 1 FROM engine_v2.command_center_8019_execution WHERE assignment_id = target_assignment FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Original execution missing'; END IF;
 SELECT * INTO STRICT claim FROM engine_v2.mike_evidence_recovery_claims WHERE assignment_id = target_assignment FOR UPDATE;
 IF claim.replacement_instance_id IS DISTINCT FROM replacement_instance OR claim.recovery_grant_digest IS DISTINCT FROM expected_grant OR claim.replacement_lease IS DISTINCT FROM expected_lease OR claim.state NOT IN ('launched','completed') THEN
 RAISE EXCEPTION 'Recovery identity or state differs'; END IF;
 IF claim.state = 'launched' THEN
 INSERT INTO engine_v2.command_center_8019_completion (assignment_id,visual_evidence_digest,receipt_key)
 VALUES (target_assignment,digest,object_key);
 UPDATE engine_v2.mike_evidence_recovery_claims SET state = 'completed' WHERE assignment_id = target_assignment;
 END IF;
 SELECT * INTO STRICT saved FROM engine_v2.command_center_8019_completion WHERE assignment_id = target_assignment;
 IF saved.visual_evidence_digest IS DISTINCT FROM digest OR saved.receipt_key IS DISTINCT FROM object_key THEN
 RAISE EXCEPTION 'Conflicting recovery receipt'; END IF;
 RETURN pg_catalog.jsonb_build_object('assignmentId',saved.assignment_id,'status','verified','visualEvidenceDigest',saved.visual_evidence_digest,'completedAt',saved.completed_at);
END
$finish$;
REVOKE ALL ON FUNCTION engine_v2.command_center_finish_mike_recovery(text,text,text,uuid,text,text) FROM PUBLIC, anon, authenticated, alpha_v2_mike_registrar_hd, alpha_v2_mike_finisher_hd;
-- No execution grants until authorization, evidence and launch adapters pass review.


-- Consume exactly one launch permit before any external creation request.
ALTER TABLE engine_v2.mike_evidence_recovery_claims ADD COLUMN launch_intent_at timestamptz;
CREATE FUNCTION engine_v2.command_center_consume_mike_launch_intent(target_instance text, expected_grant text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'pg_catalog' AS $intent$
DECLARE acquired boolean;
BEGIN
 IF current_setting('transaction_isolation') <> 'read committed' THEN RAISE EXCEPTION 'Read committed required'; END IF;
 IF expected_grant IS NULL OR expected_grant !~ '^[a-f0-9]{64}$' OR target_instance IS DISTINCT FROM 'alpha-v2-recovery-8019-' || expected_grant THEN RAISE EXCEPTION 'Invalid launch identity'; END IF;
 UPDATE engine_v2.mike_evidence_recovery_claims SET launch_intent_at=clock_timestamp()
 WHERE assignment_id='8019' AND replacement_instance_id=target_instance AND recovery_grant_digest=expected_grant AND state='claimed' AND launch_intent_at IS NULL;
 acquired := FOUND;
 RETURN jsonb_build_object('acquired',acquired,'instanceId',target_instance,'grantDigest',expected_grant);
END
$intent$;
REVOKE ALL ON FUNCTION engine_v2.command_center_consume_mike_launch_intent(text,text) FROM PUBLIC, anon, authenticated, alpha_v2_mike_registrar_hd, alpha_v2_mike_finisher_hd;

-- Private, read-only completion verification capability. This function checks the
-- existing durable receipt and recovery claim, never writes or starts a workflow.
-- Its only caller is the restricted finisher identity, after independently
-- validating the signed grant. No table SELECT grants are added to that role.
CREATE FUNCTION engine_v2.command_center_read_mike_recovery_completion(
 target_assignment text, replacement_instance text, expected_grant text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'pg_catalog'
AS $read_receipt$
DECLARE stored_digest text;
BEGIN
 IF target_assignment IS DISTINCT FROM '8019'
  OR expected_grant IS NULL OR expected_grant !~ '^[a-f0-9]{64}$'
  OR replacement_instance IS DISTINCT FROM 'alpha-v2-recovery-8019-' || expected_grant
 THEN RAISE EXCEPTION 'Invalid recovery receipt identity'; END IF;
 SELECT c.visual_evidence_digest INTO stored_digest
 FROM engine_v2.command_center_8019_completion AS c
 JOIN engine_v2.mike_evidence_recovery_claims AS r
  ON r.assignment_id = c.assignment_id
 WHERE c.assignment_id = '8019'
  AND r.replacement_instance_id = replacement_instance
  AND r.recovery_grant_digest = expected_grant
  AND r.state = 'completed'
  AND c.receipt_key = 'alpha-v2/private-evidence/8019/receipt.json'
  AND c.visual_evidence_digest ~ '^[a-f0-9]{64}$';
 IF NOT FOUND THEN RETURN NULL; END IF;
 RETURN pg_catalog.jsonb_build_object('status','verified',
  'assignmentId',target_assignment,'instanceId',replacement_instance,
  'grantDigest',expected_grant,'visualEvidenceDigest',stored_digest);
END
$read_receipt$;
REVOKE ALL ON FUNCTION engine_v2.command_center_read_mike_recovery_completion(text,text,text)
 FROM PUBLIC, anon, authenticated, alpha_v2_mike_registrar_hd, alpha_v2_mike_finisher_hd;
-- Narrow capability: finisher can execute this verified read only, and
-- cannot directly SELECT, INSERT, UPDATE or DELETE recovery evidence tables.
GRANT USAGE ON SCHEMA engine_v2 TO alpha_v2_mike_finisher_hd;
GRANT EXECUTE ON FUNCTION engine_v2.command_center_read_mike_recovery_completion(text,text,text)
 TO alpha_v2_mike_finisher_hd;

-- Read only the one preexisting Mike 8019 execution registration. The
-- trusted registrar can verify identity without direct SELECT on the ledger.
CREATE FUNCTION engine_v2.command_center_read_mike_original(target_assignment text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'pg_catalog'
AS $read_original$
DECLARE rec engine_v2.command_center_8019_execution%ROWTYPE;
BEGIN
 IF target_assignment IS DISTINCT FROM '8019'
 THEN RAISE EXCEPTION 'Invalid original registration identity'; END IF;
 SELECT * INTO rec FROM engine_v2.command_center_8019_execution
 WHERE assignment_id=target_assignment;
 IF NOT FOUND OR rec.instance_id IS NULL OR
  rec.manifest_digest IS NULL OR rec.manifest_digest !~ '^[a-f0-9]{64}$' OR
  rec.instance_id IS DISTINCT FROM 'alpha-v2-8019-' || rec.manifest_digest OR
  rec.signer_commit IS DISTINCT FROM 'e944d70f9fdf835989c062e1c8df6a97dc15fe15'
 THEN RETURN NULL; END IF;
 RETURN pg_catalog.jsonb_build_object(
  'assignment_id',rec.assignment_id,
  'instance_id',rec.instance_id,
  'manifest_digest',rec.manifest_digest,
  'signer_commit',rec.signer_commit);
END
$read_original$;
REVOKE ALL ON FUNCTION engine_v2.command_center_read_mike_original(text)
 FROM PUBLIC,anon,authenticated,alpha_v2_mike_registrar_hd,alpha_v2_mike_finisher_hd;
GRANT USAGE ON SCHEMA engine_v2 TO alpha_v2_mike_registrar_hd;
GRANT EXECUTE ON FUNCTION engine_v2.command_center_read_mike_original(text)
 TO alpha_v2_mike_registrar_hd;

COMMIT;
