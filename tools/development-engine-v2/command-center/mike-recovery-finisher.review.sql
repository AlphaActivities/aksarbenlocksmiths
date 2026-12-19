-- Review only. Apply with claims schema and original finisher guard.
BEGIN;
CREATE FUNCTION engine_v2.command_center_finish_mike_recovery(original_instance text, original_manifest text, grant_digest text, replacement_instance text, digest text, object_key text)
RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'pg_catalog'
AS $finish$
DECLARE
 claim engine_v2.mike_evidence_recovery_claims%ROWTYPE;
 saved engine_v2.command_center_8019_completion%ROWTYPE;
BEGIN
 IF current_setting('transaction_isolation') <> 'read committed' THEN
  RAISE EXCEPTION 'Recovery requires read committed isolation';
 END IF;
 IF digest IS NULL OR digest !~ '^[0-9a-f]{64}$' OR object_key IS DISTINCT FROM 'alpha-v2/private-evidence/8019/receipt.json' THEN
  RAISE EXCEPTION 'Invalid receipt identity';
 END IF;
 PERFORM 1 FROM engine_v2.command_center_8019_execution
 WHERE assignment_id = '8019' AND instance_id = original_instance AND manifest_digest = original_manifest FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Original execution missing'; END IF;
 SELECT * INTO STRICT claim FROM engine_v2.mike_evidence_recovery_claims
 WHERE assignment_id = '8019' AND original_instance_id = original_instance
 AND original_manifest_digest = original_manifest AND recovery_grant_digest = grant_digest
 AND replacement_instance_id = replacement_instance FOR UPDATE;
 IF claim.state NOT IN ('launched','completed') THEN RAISE EXCEPTION 'Recovery not launched'; END IF;
 IF claim.state = 'launched' THEN
  INSERT INTO engine_v2.command_center_8019_completion (assignment_id, visual_evidence_digest, receipt_key)
  VALUES ('8019', digest, object_key);
  UPDATE engine_v2.mike_evidence_recovery_claims SET state = 'completed' WHERE assignment_id = '8019';
 END IF;
 SELECT * INTO STRICT saved FROM engine_v2.command_center_8019_completion WHERE assignment_id = '8019';
 IF saved.visual_evidence_digest IS DISTINCT FROM digest OR saved.receipt_key IS DISTINCT FROM object_key THEN
  RAISE EXCEPTION 'Conflicting recovery receipt';
 END IF;
 RETURN pg_catalog.jsonb_build_object('assignmentId',saved.assignment_id,'status','verified','visualEvidenceDigest',saved.visual_evidence_digest,'completedAt',saved.completed_at);
END
$finish$;
REVOKE ALL ON FUNCTION engine_v2.command_center_finish_mike_recovery(text,text,text,text,text,text) FROM PUBLIC, anon, authenticated;
COMMIT;
-- Dedicated finisher privilege and independent evidence/authorization verification
-- are prerequisites. A completed retry returns only the identical receipt.
