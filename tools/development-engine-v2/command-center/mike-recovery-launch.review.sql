-- Review only. Provider identity and active authorization must be independently verified by caller.
BEGIN;
CREATE FUNCTION engine_v2.command_center_confirm_mike_recovery_launch(
 target_assignment text, replacement_instance text, expected_grant text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'pg_catalog'
AS $launch$
DECLARE saved engine_v2.mike_evidence_recovery_claims%ROWTYPE;
BEGIN
 IF target_assignment IS DISTINCT FROM '8019' OR replacement_instance IS NULL OR expected_grant IS NULL THEN
 RAISE EXCEPTION 'Invalid launch identity'; END IF;
 PERFORM 1 FROM engine_v2.command_center_8019_execution WHERE assignment_id = target_assignment FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Original execution missing'; END IF;
 SELECT * INTO STRICT saved FROM engine_v2.mike_evidence_recovery_claims WHERE assignment_id = target_assignment FOR UPDATE;
 IF saved.replacement_instance_id IS DISTINCT FROM replacement_instance OR saved.recovery_grant_digest IS DISTINCT FROM expected_grant THEN
 RAISE EXCEPTION 'Conflicting launch identity'; END IF;
 IF saved.state = 'claimed' THEN
 UPDATE engine_v2.mike_evidence_recovery_claims SET state = 'launched' WHERE assignment_id = target_assignment RETURNING * INTO saved;
 END IF;
 RETURN pg_catalog.jsonb_build_object('assignmentId',saved.assignment_id,'instanceId',saved.replacement_instance_id,'state',saved.state);
END
$launch$;
REVOKE ALL ON FUNCTION engine_v2.command_center_confirm_mike_recovery_launch(text,text,text) FROM PUBLIC, anon, authenticated;
-- No execution grants before independent review and provider reconciliation integration.
COMMIT;
