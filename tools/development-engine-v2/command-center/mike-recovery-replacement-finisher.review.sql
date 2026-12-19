-- Review only. Requires recovery capabilities and original finisher guard.
BEGIN;
CREATE FUNCTION engine_v2.command_center_finish_mike_recovery(
 target_assignment text, replacement_instance text, expected_grant text,
 expected_lease uuid, digest text, object_key text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'pg_catalog'
AS $finish$
DECLARE claim engine_v2.mike_evidence_recovery_claims%ROWTYPE;
DECLARE saved engine_v2.command_center_8019_completion%ROWTYPE;
BEGIN
 IF target_assignment IS DISTINCT FROM '8019' OR digest IS NULL OR digest !~ '^[a-f0-9]{64}$' OR object_key IS NULL OR object_key = '' THEN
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
REVOKE ALL ON FUNCTION engine_v2.command_center_finish_mike_recovery(text,text,text,uuid,text,text) FROM PUBLIC, anon, authenticated;
-- No execution grants until authorization, evidence and launch adapters pass review.
COMMIT;
