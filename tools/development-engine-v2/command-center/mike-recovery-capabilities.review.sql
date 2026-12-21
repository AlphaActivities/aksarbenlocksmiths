-- Review only. Apply only after independent migration and capability review.
BEGIN;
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
 'instanceId',saved.replacement_instance_id,'state',saved.state);
END
$claim$;
REVOKE ALL ON FUNCTION engine_v2.command_center_claim_mike_recovery(text,text,text,text) FROM PUBLIC, anon, authenticated;
-- Deliberately no EXECUTE grant until the original finisher guard,
-- verified authorization adapter and replacement completion are reviewed.
COMMIT;
