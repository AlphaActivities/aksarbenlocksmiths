BEGIN;
CREATE FUNCTION engine_v2.command_center_read_mike_evidence_registration(
 target_assignment text, expected_manifest text, expected_lease uuid
)
RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'pg_catalog'
AS $read$
 SELECT pg_catalog.jsonb_build_object('assignmentId', e.assignment_id,
  'manifestDigest', e.manifest_digest, 'lease', e.lease, 'signerCommit', e.signer_commit)
 FROM engine_v2.command_center_8019_execution e
 WHERE e.assignment_id IN ('8019','8020') AND e.assignment_id = target_assignment
 AND e.manifest_digest = expected_manifest AND e.lease = expected_lease
$read$;
REVOKE ALL ON FUNCTION engine_v2.command_center_read_mike_evidence_registration(text,text,uuid)
 FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION engine_v2.command_center_read_mike_evidence_registration(text,text,uuid)
 TO alpha_v2_mike_evidence_registrar;
COMMIT;
