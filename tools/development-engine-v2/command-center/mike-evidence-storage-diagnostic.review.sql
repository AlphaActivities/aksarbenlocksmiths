BEGIN;
-- Keep diagnostic artifacts outside baseline, screenshot and receipt paths.
CREATE POLICY alpha_v2_mike_evidence_diagnostic_read ON storage.objects
FOR SELECT TO authenticated USING (
 bucket_id = 'alpha-v2-mike-evidence'
 AND (SELECT engine_v2.is_mike_evidence_storage_identity())
 AND name ~ '^diagnostics/[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}/(8019|8020)[.]json$'
);
CREATE POLICY alpha_v2_mike_evidence_diagnostic_create ON storage.objects
FOR INSERT TO authenticated WITH CHECK (
 bucket_id = 'alpha-v2-mike-evidence'
 AND (SELECT engine_v2.is_mike_evidence_storage_identity())
 AND name ~ '^diagnostics/[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}/(8019|8020)[.]json$'
);
COMMIT;
