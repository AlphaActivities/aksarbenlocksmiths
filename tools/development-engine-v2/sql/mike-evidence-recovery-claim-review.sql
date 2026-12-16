-- Review only. Execute through a restricted registrar transaction after
-- independent verification of the recovery grant and retained evidence.
-- Parameters: original instance, original manifest, grant digest,
-- evidence digest, replacement instance.
BEGIN ISOLATION LEVEL SERIALIZABLE;
-- The registrar must treat zero returned rows or serialization failure
-- as a stop requiring reconciliation, never as permission to launch.
WITH original AS MATERIALIZED (
 SELECT assignment_id, instance_id, manifest_digest
 FROM engine_v2.command_center_8019_execution
 WHERE assignment_id = '8019' AND instance_id = $1 AND manifest_digest = $2
 FOR UPDATE
)
INSERT INTO engine_v2.mike_evidence_recovery_claims
 (assignment_id, original_instance_id, original_manifest_digest,
 recovery_grant_digest, evidence_digest, replacement_instance_id)
SELECT assignment_id, instance_id, manifest_digest, $3, $4, $5
FROM original
WHERE NOT EXISTS (SELECT 1 FROM engine_v2.command_center_8019_completion WHERE assignment_id = '8019')
ON CONFLICT DO NOTHING
RETURNING assignment_id, replacement_instance_id, state;
COMMIT;
-- Provider launch must follow successful commit, not merely RETURNING.
-- Finisher coordination and deterministic provider reconciliation must
-- be reviewed before enabling this query in a live registrar.
