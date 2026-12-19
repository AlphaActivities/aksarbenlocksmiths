-- Review only. Requires recovery claims schema and original finisher guard.
-- Dedicated registrar EXECUTE grant must be reviewed separately.
BEGIN;
CREATE FUNCTION engine_v2.command_center_claim_mike_recovery(original_instance text, original_manifest text, grant_digest text, retained_digest text, replacement_instance text)
RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'pg_catalog'
AS $claim$
DECLARE
 saved engine_v2.mike_evidence_recovery_claims%ROWTYPE;
BEGIN
 IF current_setting('transaction_isolation') <> 'read committed' THEN
  RAISE EXCEPTION 'Recovery requires read committed isolation';
 END IF;
 IF original_instance IS NULL OR original_manifest IS NULL OR grant_digest IS NULL OR retained_digest IS NULL OR replacement_instance IS NULL
 OR original_manifest !~ '^[0-9a-f]{64}$' OR grant_digest !~ '^[0-9a-f]{64}$' OR retained_digest !~ '^[0-9a-f]{64}$'
 OR replacement_instance = original_instance THEN
  RAISE EXCEPTION 'Invalid recovery identity';
 END IF;
 PERFORM 1 FROM engine_v2.command_center_8019_execution
 WHERE assignment_id = '8019' AND instance_id = original_instance AND manifest_digest = original_manifest
 FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Original execution missing'; END IF;
 IF EXISTS (SELECT 1 FROM engine_v2.command_center_8019_completion WHERE assignment_id = '8019') THEN
  RAISE EXCEPTION 'Completion already exists';
 END IF;
 INSERT INTO engine_v2.mike_evidence_recovery_claims
 (assignment_id, original_instance_id, original_manifest_digest, recovery_grant_digest, evidence_digest, replacement_instance_id)
 VALUES ('8019', original_instance, original_manifest, grant_digest, retained_digest, replacement_instance)
 ON CONFLICT DO NOTHING RETURNING * INTO saved;
 IF NOT FOUND THEN RAISE EXCEPTION 'Existing recovery claim requires reconciliation'; END IF;
 RETURN pg_catalog.jsonb_build_object('assignmentId',saved.assignment_id,'replacementInstanceId',saved.replacement_instance_id,'state',saved.state);
END
$claim$;
REVOKE ALL ON FUNCTION engine_v2.command_center_claim_mike_recovery(text,text,text,text,text) FROM PUBLIC, anon, authenticated;
COMMIT;
-- Caller must independently verify signed authorization, retained evidence,
-- deterministic replacement identity and provider absence before invoking.
-- No launch until transaction commit is confirmed; ambiguous outcomes reconcile.
