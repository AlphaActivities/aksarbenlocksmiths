BEGIN;

-- The private finisher will publish one receipt after evidence retention.
-- Application roles get no direct access to this table.
CREATE TABLE engine_v2.command_center_8019_execution (
 assignment_id text PRIMARY KEY CHECK (assignment_id = '8019'),
 manifest_digest text NOT NULL CHECK (manifest_digest ~ '^[a-f0-9]{64}$'),
 lease uuid NOT NULL,
 signer_commit text NOT NULL CHECK (signer_commit ~ '^[a-f0-9]{40}$'),
 instance_id text NOT NULL UNIQUE
);
ALTER TABLE engine_v2.command_center_8019_execution ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE engine_v2.command_center_8019_execution FROM PUBLIC, anon, authenticated;

CREATE TABLE engine_v2.command_center_8019_completion (
 assignment_id text PRIMARY KEY CHECK (assignment_id = '8019'),
 visual_evidence_digest text NOT NULL CHECK (visual_evidence_digest ~ '^[a-f0-9]{64}$'),
 receipt_key text NOT NULL CHECK (receipt_key = 'alpha-v2/private-evidence/8019/receipt.json'),
 completed_at timestamptz NOT NULL DEFAULT pg_catalog.now()
);
ALTER TABLE engine_v2.command_center_8019_completion ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE engine_v2.command_center_8019_completion FROM PUBLIC, anon, authenticated;

CREATE FUNCTION engine_v2.command_center_8019_completion_notice()
RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'pg_catalog'
AS $notice$
BEGIN
 INSERT INTO engine_v2.command_center_notifications(owner_id, event_key, title, message)
 SELECT owner.user_id,
  'alpha:8019:verified',
  'Mike assignment 8019 verified',
  'Private staging evidence is ready. Open assignment 8019 in Engineering Laboratory to review all six screenshots.'
 FROM engine_v2.command_center_owners owner
 ON CONFLICT (owner_id, event_key) DO NOTHING;
 RETURN NEW;
END
$notice$;
REVOKE ALL ON FUNCTION engine_v2.command_center_8019_completion_notice() FROM PUBLIC, anon, authenticated;

CREATE TRIGGER alpha_v2_8019_completion_notice
AFTER INSERT ON engine_v2.command_center_8019_completion
FOR EACH ROW EXECUTE FUNCTION engine_v2.command_center_8019_completion_notice();

-- Only a dedicated private registrar may call this after validating the standing
-- signature and its scope. A repeated submission must use the original lease.
CREATE FUNCTION engine_v2.command_center_register_8019(expected_manifest text, verified_signer_commit text)
RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'pg_catalog'
AS $register$
DECLARE
 saved engine_v2.command_center_8019_execution%ROWTYPE;
BEGIN
 INSERT INTO engine_v2.command_center_8019_execution
  (assignment_id, manifest_digest, lease, signer_commit, instance_id)
 VALUES ('8019', expected_manifest, pg_catalog.gen_random_uuid(), verified_signer_commit,
  'alpha-v2-8019-' || expected_manifest)
 ON CONFLICT (assignment_id) DO NOTHING;
 SELECT * INTO STRICT saved FROM engine_v2.command_center_8019_execution
 WHERE assignment_id = '8019' FOR UPDATE;
 IF saved.manifest_digest IS DISTINCT FROM expected_manifest
 OR saved.signer_commit IS DISTINCT FROM verified_signer_commit THEN
  RAISE EXCEPTION 'Conflicting assignment 8019 registration';
 END IF;
 RETURN pg_catalog.jsonb_build_object('assignmentId', saved.assignment_id,
  'manifestDigest', saved.manifest_digest, 'lease', saved.lease, 'instanceId', saved.instance_id);
END
$register$;
REVOKE ALL ON FUNCTION engine_v2.command_center_register_8019(text,text)
 FROM PUBLIC, anon, authenticated;

-- Grant EXECUTE only when a dedicated finisher identity and verified
-- registration-to-completion binding are available.
CREATE FUNCTION engine_v2.command_center_finish_8019(digest text, object_key text, expected_manifest text, expected_lease uuid)
RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'pg_catalog'
AS $finish$
DECLARE
 saved engine_v2.command_center_8019_completion%ROWTYPE;
BEGIN
 PERFORM 1 FROM engine_v2.command_center_8019_execution
 WHERE assignment_id = '8019' AND manifest_digest = expected_manifest AND lease = expected_lease
 FOR UPDATE;
 IF NOT FOUND THEN
  RAISE EXCEPTION '8019 execution lease or manifest differs';
 END IF;

 INSERT INTO engine_v2.command_center_8019_completion
  (assignment_id, visual_evidence_digest, receipt_key)
 VALUES ('8019', digest, object_key)
 ON CONFLICT (assignment_id) DO NOTHING;

 SELECT * INTO STRICT saved
 FROM engine_v2.command_center_8019_completion WHERE assignment_id = '8019';
 IF saved.visual_evidence_digest IS DISTINCT FROM digest
 OR saved.receipt_key IS DISTINCT FROM object_key THEN
  RAISE EXCEPTION 'Conflicting assignment 8019 receipt';
 END IF;
 RETURN pg_catalog.jsonb_build_object(
  'assignmentId', saved.assignment_id, 'status', 'verified',
  'visualEvidenceDigest', saved.visual_evidence_digest, 'completedAt', saved.completed_at);
END
$finish$;
REVOKE ALL ON FUNCTION engine_v2.command_center_finish_8019(text, text, text, uuid)
 FROM PUBLIC, anon, authenticated;

COMMIT;
