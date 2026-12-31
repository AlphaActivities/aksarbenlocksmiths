-- DORMANT provider-policy candidate, NOT an authorized live migration.
-- Prerequisite: separately approved and installed exact live pilot, capture
-- plan/claim schemas and owner identity. This file creates no login or grant
-- scope, activates no ledger and changes no historical object policy.
BEGIN;
DO $$ BEGIN
 IF current_setting('mike.github_provider_policy_review',true) IS DISTINCT FROM 'yes'
 OR current_database()<>'postgres'
 OR to_regnamespace('engine_v2_mike_github_capture') IS NULL
 OR to_regnamespace('engine_v2_mike_pilot') IS NULL
 OR to_regrole('mike_github_capture_owner') IS NULL
 OR NOT EXISTS(SELECT 1 FROM storage.buckets WHERE id='alpha-v2-mike-evidence' AND public IS FALSE)
 OR NOT EXISTS(SELECT 1 FROM pg_class WHERE oid='storage.objects'::regclass AND relrowsecurity)
 OR EXISTS(SELECT 1 FROM storage.objects WHERE bucket_id='alpha-v2-mike-evidence' AND name LIKE 'review-fresh/%')
 OR (SELECT count(*) FROM engine_v2_mike_pilot.pilot WHERE singleton AND NOT enabled AND NOT retired)<>1
 OR EXISTS(SELECT 1 FROM engine_v2_mike_pilot.pilot WHERE enabled OR retired)
 THEN RAISE EXCEPTION 'provider policy prerequisites not established'; END IF;
END $$;
SET LOCAL ROLE mike_github_capture_owner;
-- Semantic screen slot and ledger operation slot are distinct: private asset
-- reads and closure need their own durable operation slots.
CREATE TABLE engine_v2_mike_github_capture.storage_scope(
 slot integer PRIMARY KEY REFERENCES engine_v2_mike_github_capture.slot_plan(slot),
 object_key text NOT NULL UNIQUE CHECK(object_key ~ '^review-fresh/[a-f0-9]{64}/(before|after)/[a-f0-9]{40}/[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}/(390|820|1440)[.]png$'),
 writer_id uuid NOT NULL, reader_id uuid NOT NULL CHECK(reader_id<>writer_id),
 read_ledger_slot integer NOT NULL UNIQUE CHECK(read_ledger_slot>0),
 read_operation_digest text NOT NULL CHECK(read_operation_digest ~ '^[a-f0-9]{64}$'),
 expires_at timestamptz NOT NULL, revoked boolean NOT NULL DEFAULT false
);
ALTER TABLE engine_v2_mike_github_capture.storage_scope ENABLE ROW LEVEL SECURITY;
ALTER TABLE engine_v2_mike_github_capture.storage_scope FORCE ROW LEVEL SECURITY;
CREATE POLICY capture_owner_only ON engine_v2_mike_github_capture.storage_scope TO mike_github_capture_owner USING(true) WITH CHECK(true);
REVOKE ALL ON engine_v2_mike_github_capture.storage_scope FROM PUBLIC;
CREATE FUNCTION engine_v2_mike_github_capture.storage_allowed(b text,k text,a text)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
 SELECT EXISTS(
 SELECT 1 FROM engine_v2_mike_github_capture.storage_scope s
 JOIN engine_v2_mike_github_capture.slot_plan p USING(slot)
 JOIN engine_v2_mike_github_capture.claim c USING(slot)
 JOIN engine_v2_mike_pilot.debit d ON d.slot=CASE WHEN a='write' THEN p.ledger_slot ELSE s.read_ledger_slot END
 JOIN engine_v2_mike_pilot.pilot pilot ON pilot.singleton
 WHERE b='alpha-v2-mike-evidence' AND k=s.object_key
 AND p.slot BETWEEN 1 AND 6 AND p.phase=CASE WHEN p.slot<=3 THEN 'before' ELSE 'after' END
 AND p.commit_sha=CASE WHEN p.slot<=3 THEN '5881856e33b53e849c36d0ba1b9c598ed49f4388' ELSE 'd39a24009d420f00e1d9bc6b0715f4a326a32069' END
 AND p.width=(ARRAY[390,820,1440])[((p.slot-1)%3)+1]
 AND k='review-fresh/'||p.run_nonce||'/'||p.phase||'/'||p.commit_sha||'/'||p.version||'/'||p.width||'.png'
 AND c.grant_digest=p.grant_digest AND c.manifest_digest=p.manifest_digest
 AND c.operation_digest=p.operation_digest AND c.release_digest=p.release_digest
 AND c.run_nonce=p.run_nonce AND c.run_id=p.run_id AND c.check_run_id=p.check_run_id
 AND s.read_ledger_slot<>p.ledger_slot
 AND d.operation_digest=CASE WHEN a='write' THEN p.operation_digest ELSE s.read_operation_digest END
 AND d.request_id='mike-pilot-'||p.grant_digest||'-'||d.slot
 AND d.outcome IS NULL AND pilot.enabled AND NOT pilot.retired
 AND pilot.grant_digest=p.grant_digest AND pilot.manifest_digest=p.manifest_digest
 AND pilot.expires_at>statement_timestamp() AND p.valid_until>statement_timestamp() AND s.expires_at>statement_timestamp()
 AND NOT p.revoked AND NOT s.revoked
 AND ((a='write' AND auth.uid()=s.writer_id) OR (a='read' AND auth.uid()=s.reader_id)))
$$;
REVOKE ALL ON FUNCTION engine_v2_mike_github_capture.storage_allowed(text,text,text) FROM PUBLIC;
GRANT USAGE ON SCHEMA engine_v2_mike_github_capture TO authenticated;
GRANT EXECUTE ON FUNCTION engine_v2_mike_github_capture.storage_allowed(text,text,text) TO authenticated;
RESET ROLE;
-- An extra restrictive gate prevents a later permissive authenticated policy
-- accidentally widening access to this namespace. Other objects unaffected.
CREATE POLICY mike_capture_create ON storage.objects FOR INSERT TO authenticated
 WITH CHECK(engine_v2_mike_github_capture.storage_allowed(bucket_id,name,'write'));
CREATE POLICY mike_capture_read ON storage.objects FOR SELECT TO authenticated
 USING(engine_v2_mike_github_capture.storage_allowed(bucket_id,name,'read'));
CREATE POLICY mike_capture_create_guard ON storage.objects AS RESTRICTIVE FOR INSERT TO authenticated
 WITH CHECK(bucket_id IS DISTINCT FROM 'alpha-v2-mike-evidence' OR name NOT LIKE 'review-fresh/%' OR engine_v2_mike_github_capture.storage_allowed(bucket_id,name,'write'));
CREATE POLICY mike_capture_read_guard ON storage.objects AS RESTRICTIVE FOR SELECT TO authenticated
 USING(bucket_id IS DISTINCT FROM 'alpha-v2-mike-evidence' OR name NOT LIKE 'review-fresh/%' OR engine_v2_mike_github_capture.storage_allowed(bucket_id,name,'read'));
CREATE POLICY mike_capture_update_guard ON storage.objects AS RESTRICTIVE FOR UPDATE TO authenticated
 USING(bucket_id IS DISTINCT FROM 'alpha-v2-mike-evidence' OR name NOT LIKE 'review-fresh/%')
 WITH CHECK(bucket_id IS DISTINCT FROM 'alpha-v2-mike-evidence' OR name NOT LIKE 'review-fresh/%');
CREATE POLICY mike_capture_delete_guard ON storage.objects AS RESTRICTIVE FOR DELETE TO authenticated
 USING(bucket_id IS DISTINCT FROM 'alpha-v2-mike-evidence' OR name NOT LIKE 'review-fresh/%');
COMMIT;
