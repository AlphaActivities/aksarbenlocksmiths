BEGIN;
ALTER TABLE engine_v2.command_center_8019_execution
 DROP CONSTRAINT command_center_8019_execution_assignment_id_check,
 ADD CONSTRAINT command_center_mike_execution_assignment_id_check CHECK (assignment_id IN ('8019','8020'));
ALTER TABLE engine_v2.command_center_8019_completion
 DROP CONSTRAINT command_center_8019_completion_assignment_id_check,
 DROP CONSTRAINT command_center_8019_completion_receipt_key_check,
 ADD CONSTRAINT command_center_mike_completion_assignment_id_check CHECK (assignment_id IN ('8019','8020')),
 ADD CONSTRAINT command_center_mike_completion_receipt_key_check
  CHECK (receipt_key = 'alpha-v2/private-evidence/' || assignment_id || '/receipt.json');

CREATE OR REPLACE FUNCTION engine_v2.command_center_8019_completion_notice()
RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'pg_catalog'
AS $notice$
BEGIN
 INSERT INTO engine_v2.command_center_notifications(owner_id, event_key, title, message)
 SELECT owner.user_id,
  'alpha:' || NEW.assignment_id || ':verified',
  'Mike assignment ' || NEW.assignment_id || ' verified',
  'Private staging evidence is ready. Open assignment ' || NEW.assignment_id || ' in Engineering Laboratory to review all six screenshots.'
 FROM engine_v2.command_center_owners owner
 ON CONFLICT (owner_id, event_key) DO NOTHING;
 RETURN NEW;
END
$notice$;
REVOKE ALL ON FUNCTION engine_v2.command_center_8019_completion_notice() FROM PUBLIC, anon, authenticated;

CREATE FUNCTION engine_v2.command_center_register_mike_evidence(target_assignment text, expected_manifest text, verified_signer_commit text)
RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'pg_catalog'
AS $register$
DECLARE
 saved engine_v2.command_center_8019_execution%ROWTYPE;
BEGIN
 IF target_assignment IS NULL OR target_assignment NOT IN ('8019', '8020') THEN
  RAISE EXCEPTION 'Unsupported Mike evidence assignment';
 END IF;
 INSERT INTO engine_v2.command_center_8019_execution
  (assignment_id, manifest_digest, lease, signer_commit, instance_id)
 VALUES (target_assignment, expected_manifest, pg_catalog.gen_random_uuid(), verified_signer_commit,
  'alpha-v2-' || target_assignment || '-' || expected_manifest)
 ON CONFLICT (assignment_id) DO NOTHING;
 SELECT * INTO STRICT saved FROM engine_v2.command_center_8019_execution
 WHERE assignment_id = target_assignment FOR UPDATE;
 IF saved.manifest_digest IS DISTINCT FROM expected_manifest
 OR saved.signer_commit IS DISTINCT FROM verified_signer_commit THEN
  RAISE EXCEPTION 'Conflicting Mike assignment registration';
 END IF;
 RETURN pg_catalog.jsonb_build_object('assignmentId', saved.assignment_id,
  'manifestDigest', saved.manifest_digest, 'lease', saved.lease, 'instanceId', saved.instance_id);
END
$register$;
REVOKE ALL ON FUNCTION engine_v2.command_center_register_mike_evidence(text,text,text)
 FROM PUBLIC, anon, authenticated;

-- Grant EXECUTE only when a dedicated finisher identity and verified
-- registration-to-completion binding are available.
CREATE FUNCTION engine_v2.command_center_finish_mike_evidence(target_assignment text, digest text, object_key text, expected_manifest text, expected_lease uuid)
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

COMMIT;
