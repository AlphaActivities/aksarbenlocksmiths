-- Review only. Requires the reviewed recovery claims table and existing runtime migration.
-- Preserve existing function ownership and EXECUTE grants.
BEGIN;
CREATE OR REPLACE FUNCTION engine_v2.command_center_finish_mike_evidence(target_assignment text, digest text, object_key text, expected_manifest text, expected_lease uuid)
RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'pg_catalog'
AS $finish$
DECLARE
 saved engine_v2.command_center_8019_completion%ROWTYPE;
BEGIN
 PERFORM 1 FROM engine_v2.command_center_8019_execution
 WHERE assignment_id = target_assignment AND manifest_digest = expected_manifest AND lease = expected_lease
 FOR UPDATE;
 IF NOT FOUND THEN
  RAISE EXCEPTION 'Mike execution lease or manifest differs';
 END IF;
 IF target_assignment = '8019' AND EXISTS (
  SELECT 1 FROM engine_v2.mike_evidence_recovery_claims WHERE assignment_id = target_assignment
 ) THEN
  RAISE EXCEPTION 'Mike recovery claim requires reconciliation';
 END IF;
 INSERT INTO engine_v2.command_center_8019_completion
  (assignment_id, visual_evidence_digest, receipt_key)
 VALUES (target_assignment, digest, object_key)
 ON CONFLICT (assignment_id) DO NOTHING;
 SELECT * INTO STRICT saved FROM engine_v2.command_center_8019_completion WHERE assignment_id = target_assignment;
 IF saved.visual_evidence_digest IS DISTINCT FROM digest OR saved.receipt_key IS DISTINCT FROM object_key THEN
  RAISE EXCEPTION 'Conflicting Mike assignment receipt';
 END IF;
 RETURN pg_catalog.jsonb_build_object('assignmentId', saved.assignment_id, 'status', 'verified',
 'visualEvidenceDigest', saved.visual_evidence_digest, 'completedAt', saved.completed_at);
END
$finish$;
REVOKE ALL ON FUNCTION engine_v2.command_center_finish_mike_evidence(text,text,text,text,uuid) FROM PUBLIC, anon, authenticated;
COMMIT;
