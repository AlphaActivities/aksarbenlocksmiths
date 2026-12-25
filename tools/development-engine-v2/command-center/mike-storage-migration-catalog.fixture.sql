-- Disposable PostgreSQL 17 fixture only. Never run against a live database.
CREATE ROLE anon;
CREATE ROLE authenticated;
CREATE SCHEMA auth;
CREATE SCHEMA engine_v2;
CREATE SCHEMA storage;
CREATE TABLE auth.users(id uuid PRIMARY KEY);
CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$ SELECT current_setting('fixture.user',true)::uuid $$;
CREATE TABLE engine_v2.mike_evidence_storage_identities(user_id uuid PRIMARY KEY);
INSERT INTO auth.users VALUES ('10000000-0000-0000-0000-000000000001');
INSERT INTO engine_v2.mike_evidence_storage_identities VALUES ('10000000-0000-0000-0000-000000000001');
CREATE FUNCTION engine_v2.is_mike_evidence_storage_identity() RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'pg_catalog' AS $function$
 select exists (
  select 1 from engine_v2.mike_evidence_storage_identities where user_id = (select auth.uid())
 )
$function$;
REVOKE ALL ON FUNCTION engine_v2.is_mike_evidence_storage_identity() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION engine_v2.is_mike_evidence_storage_identity() TO authenticated;
CREATE TABLE storage.buckets(id text PRIMARY KEY,public boolean,file_size_limit bigint,allowed_mime_types text[]);
CREATE TABLE storage.objects(bucket_id text,name text,PRIMARY KEY(bucket_id,name));
ALTER TABLE storage.buckets ENABLE ROW LEVEL SECURITY;
ALTER TABLE storage.objects ENABLE ROW LEVEL SECURITY;
GRANT SELECT,INSERT,UPDATE,DELETE ON storage.buckets,storage.objects TO anon,authenticated;
INSERT INTO storage.buckets VALUES ('alpha-v2-mike-evidence',false,15000064,ARRAY['image/png','application/octet-stream','application/json']);
INSERT INTO storage.objects VALUES ('alpha-v2-mike-evidence','before/aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa/10000000-0000-0000-0000-000000000001/390.png');
INSERT INTO storage.objects SELECT 'alpha-v2-mike-evidence','diagnostics/10000000-0000-0000-0000-'||lpad(g::text,12,'0')||'/8019.json' FROM generate_series(1,5) g;
CREATE TABLE engine_v2.command_center_8019_execution(assignment_id text PRIMARY KEY);
CREATE TABLE engine_v2.command_center_8019_completion(assignment_id text PRIMARY KEY);
INSERT INTO engine_v2.command_center_8019_execution VALUES ('8019');
CREATE POLICY alpha_v2_mike_evidence_create ON storage.objects FOR INSERT TO authenticated WITH CHECK (((bucket_id = 'alpha-v2-mike-evidence'::text) AND ( SELECT engine_v2.is_mike_evidence_storage_identity() AS is_mike_evidence_storage_identity) AND ((name = ANY (ARRAY['receipt.json'::text, '8020/receipt.json'::text])) OR (name ~ '^(8020/)?(images/[a-f0-9]{64}|before/[a-f0-9]{40}/[a-f0-9-]{36}/(390|820|1440))[.]png$'::text))));
CREATE POLICY alpha_v2_mike_evidence_diagnostic_create ON storage.objects FOR INSERT TO authenticated WITH CHECK (((bucket_id = 'alpha-v2-mike-evidence'::text) AND ( SELECT engine_v2.is_mike_evidence_storage_identity() AS is_mike_evidence_storage_identity) AND (name ~ '^diagnostics/[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}/(8019|8020)[.]json$'::text)));
CREATE POLICY alpha_v2_mike_evidence_diagnostic_read ON storage.objects FOR SELECT TO authenticated USING (((bucket_id = 'alpha-v2-mike-evidence'::text) AND ( SELECT engine_v2.is_mike_evidence_storage_identity() AS is_mike_evidence_storage_identity) AND (name ~ '^diagnostics/[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}/(8019|8020)[.]json$'::text)));
CREATE POLICY alpha_v2_mike_evidence_read ON storage.objects FOR SELECT TO authenticated USING (((bucket_id = 'alpha-v2-mike-evidence'::text) AND ( SELECT engine_v2.is_mike_evidence_storage_identity() AS is_mike_evidence_storage_identity) AND ((name = ANY (ARRAY['receipt.json'::text, '8020/receipt.json'::text])) OR (name ~ '^(8020/)?(images/[a-f0-9]{64}|before/[a-f0-9]{40}/[a-f0-9-]{36}/(390|820|1440))[.]png$'::text))));
