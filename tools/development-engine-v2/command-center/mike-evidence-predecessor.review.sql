BEGIN;
CREATE FUNCTION engine_v2.command_center_read_mike_8019_predecessor(expected_signer text)
RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'pg_catalog'
AS $read$
 SELECT pg_catalog.jsonb_build_object(
  'receiptKey', c.receipt_key, 'visualEvidenceDigest', c.visual_evidence_digest)
 FROM engine_v2.command_center_8019_completion c
 JOIN engine_v2.command_center_8019_execution e USING (assignment_id)
 WHERE e.assignment_id = '8019' AND e.signer_commit = expected_signer
$read$;
REVOKE ALL ON FUNCTION engine_v2.command_center_read_mike_8019_predecessor(text)
 FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION engine_v2.command_center_read_mike_8019_predecessor(text)
 TO alpha_v2_mike_evidence_registrar;
COMMIT;
