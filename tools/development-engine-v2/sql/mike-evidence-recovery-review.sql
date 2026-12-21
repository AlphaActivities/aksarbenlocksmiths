-- Review only: do not apply until registrar integration and privileges are verified.
BEGIN;
CREATE TABLE engine_v2.mike_evidence_recovery_claims (
 assignment_id text PRIMARY KEY CHECK (assignment_id = '8019'),
 original_instance_id text NOT NULL UNIQUE,
 original_manifest_digest text NOT NULL CHECK (original_manifest_digest ~ '^[a-f0-9]{64}$'),
 recovery_grant_digest text NOT NULL UNIQUE CHECK (recovery_grant_digest ~ '^[a-f0-9]{64}$'),
 evidence_digest text NOT NULL CHECK (evidence_digest ~ '^[a-f0-9]{64}$'),
 replacement_instance_id text NOT NULL UNIQUE CHECK (replacement_instance_id <> original_instance_id),
 claimed_at timestamptz NOT NULL DEFAULT now(),
 state text NOT NULL DEFAULT 'claimed' CHECK (state IN ('claimed','started','reconciled'))
);
ALTER TABLE engine_v2.mike_evidence_recovery_claims ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON engine_v2.mike_evidence_recovery_claims FROM PUBLIC, anon, authenticated;
-- A later reviewed registrar transaction must lock the original execution,
-- verify no completion exists, and insert this claim before any provider call.
-- Unique constraints prevent competing claims. No client policies or grants here.
COMMIT;
