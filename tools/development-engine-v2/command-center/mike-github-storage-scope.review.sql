-- DISPOSABLE fixture only; do not apply to live storage. The existing pilot
-- claimant holds exactly one durable debit before the path is admitted.
BEGIN;
DO $$ BEGIN
 IF current_setting('mike.github_storage_disposable_fixture',true) IS DISTINCT FROM 'yes'
 OR current_database()<>'postgres' OR session_user<>'postgres'
 OR current_setting('server_version_num')::int/10000<>17
 OR to_regnamespace('engine_v2_mike_github_claim_fixture') IS NULL
 OR to_regnamespace('storage') IS NOT NULL OR to_regnamespace('auth') IS NOT NULL
 THEN RAISE EXCEPTION 'disposable private storage scope fixture required'; END IF;
END $$;
-- Emulate only the RLS boundary. The real Supabase API must independently
-- authenticate auth.uid(); this test uses a synthetic request setting.
CREATE ROLE authenticated NOLOGIN;
CREATE ROLE anon NOLOGIN;
CREATE SCHEMA auth;
CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE SET search_path=pg_catalog AS $$
 SELECT nullif(current_setting('fixture.request_uid',true),'')::uuid
$$;
CREATE SCHEMA storage;
CREATE TABLE storage.objects(bucket_id text NOT NULL,name text NOT NULL,PRIMARY KEY(bucket_id,name));
ALTER TABLE storage.objects ENABLE ROW LEVEL SECURITY;
GRANT USAGE ON SCHEMA storage,auth TO authenticated,anon;
GRANT SELECT,INSERT,UPDATE,DELETE ON storage.objects TO authenticated,anon;
GRANT USAGE ON SCHEMA auth TO mike_pilot_owner_review;
SET LOCAL ROLE mike_pilot_owner_review;
CREATE TABLE engine_v2_mike_github_claim_fixture.storage_scope(
 slot integer PRIMARY KEY REFERENCES engine_v2_mike_github_claim_fixture.slot_plan(slot),
 object_key text NOT NULL UNIQUE CHECK(object_key ~ '^review-fresh/[a-f0-9]{64}/(before|after)/[a-f0-9]{40}/[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}/(390|820|1440)[.]png$'),
 writer_id uuid NOT NULL,reader_id uuid NOT NULL CHECK(reader_id<>writer_id),
 expires_at timestamptz NOT NULL,revoked boolean NOT NULL DEFAULT false
);
ALTER TABLE engine_v2_mike_github_claim_fixture.storage_scope ENABLE ROW LEVEL SECURITY;
ALTER TABLE engine_v2_mike_github_claim_fixture.storage_scope FORCE ROW LEVEL SECURITY;
CREATE POLICY owner_only ON engine_v2_mike_github_claim_fixture.storage_scope TO mike_pilot_owner_review USING(true) WITH CHECK(true);
REVOKE ALL ON engine_v2_mike_github_claim_fixture.storage_scope FROM PUBLIC;
CREATE FUNCTION engine_v2_mike_github_claim_fixture.storage_allowed(b text,k text,a text) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
 SELECT EXISTS(
  SELECT 1 FROM engine_v2_mike_github_claim_fixture.storage_scope s
  JOIN engine_v2_mike_github_claim_fixture.slot_plan p USING(slot)
  JOIN engine_v2_mike_github_claim_fixture.claim c USING(slot)
  JOIN engine_v2_mike_pilot_review.debit d USING(slot)
  JOIN engine_v2_mike_pilot_review.pilot pilot ON pilot.singleton
  WHERE b='private-fixture' AND k=s.object_key
  AND split_part(k,'/',2)=p.run_nonce
  AND split_part(k,'/',3)=CASE WHEN p.slot<=3 THEN 'before' ELSE 'after' END
  AND split_part(k,'/',4)=CASE WHEN p.slot<=3 THEN '5881856e33b53e849c36d0ba1b9c598ed49f4388' ELSE 'd39a24009d420f00e1d9bc6b0715f4a326a32069' END
  AND split_part(k,'/',6)=(ARRAY['390.png','820.png','1440.png'])[((p.slot-1)%3)+1]
  AND c.grant_digest=p.grant_digest AND c.manifest_digest=p.manifest_digest
  AND c.operation_digest=p.operation_digest AND c.release_digest=p.release_digest
  AND c.run_nonce=p.run_nonce AND c.run_id=p.run_id AND c.check_run_id=p.check_run_id
  AND d.operation_digest=p.operation_digest AND d.request_id='mike-pilot-'||p.grant_digest||'-'||p.slot
  AND d.outcome IS NULL AND pilot.enabled AND NOT pilot.retired
  AND pilot.grant_digest=p.grant_digest AND pilot.manifest_digest=p.manifest_digest
  AND pilot.expires_at>statement_timestamp() AND p.valid_until>statement_timestamp() AND s.expires_at>statement_timestamp()
  AND NOT p.revoked AND NOT s.revoked
  AND ((a='write' AND auth.uid()=s.writer_id) OR (a='read' AND auth.uid()=s.reader_id))
 )
$$;
REVOKE ALL ON FUNCTION engine_v2_mike_github_claim_fixture.storage_allowed(text,text,text) FROM PUBLIC;
GRANT USAGE ON SCHEMA engine_v2_mike_github_claim_fixture TO authenticated;
GRANT EXECUTE ON FUNCTION engine_v2_mike_github_claim_fixture.storage_allowed(text,text,text) TO authenticated;
RESET ROLE;
CREATE POLICY fixture_github_create ON storage.objects FOR INSERT TO authenticated WITH CHECK(engine_v2_mike_github_claim_fixture.storage_allowed(bucket_id,name,'write'));
CREATE POLICY fixture_github_read ON storage.objects FOR SELECT TO authenticated USING(engine_v2_mike_github_claim_fixture.storage_allowed(bucket_id,name,'read'));
-- No update/delete policy. Existing historical provider policies are not touched.
COMMIT;
