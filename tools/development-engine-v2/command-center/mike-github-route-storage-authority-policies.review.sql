-- Review-only managed Supabase policy companion. NOT live authorization.
-- Separate exact source-bound installation and provider-boundary approval required.
-- This file never transfers storage ownership or grants a system role.
BEGIN;
SET LOCAL search_path=pg_catalog,pg_temp;
SET LOCAL lock_timeout='5s';
SET LOCAL statement_timeout='30s';
DO $$ BEGIN
 IF current_database()<>'postgres' OR current_user<>'postgres' OR session_user<>'postgres'
 OR NOT EXISTS(SELECT 1 FROM pg_settings WHERE name='supautils.policy_grants' AND source='configuration file' AND context='sighup')
 OR NOT COALESCE((current_setting('supautils.policy_grants',true)::jsonb->'postgres') ? 'storage.objects',false)
 OR NOT EXISTS(SELECT 1 FROM pg_class WHERE oid='storage.objects'::regclass AND relrowsecurity AND relowner='supabase_storage_admin'::regrole)
 OR NOT EXISTS(SELECT 1 FROM storage.buckets WHERE id='alpha-v2-mike-evidence' AND public IS FALSE)
 OR EXISTS(SELECT 1 FROM storage.objects WHERE bucket_id='alpha-v2-mike-evidence' AND name LIKE 'review-fresh/%')
 OR EXISTS(SELECT 1 FROM pg_policy WHERE polrelid='storage.objects'::regclass AND left(polname::text,11)='mike_route_')
 OR EXISTS(SELECT 1 FROM pg_roles WHERE rolname IN ('authenticated','anon') AND rolcanlogin)
 OR NOT has_schema_privilege('authenticated','auth','USAGE')
 OR NOT has_function_privilege('authenticated','auth.uid()','EXECUTE')
 OR NOT has_schema_privilege('authenticated','engine_v2_mike_github_route','USAGE')
 OR to_regprocedure('engine_v2_mike_github_route.storage_allowed_v2(text,text,text,uuid)') IS NULL
 OR NOT has_function_privilege('authenticated','engine_v2_mike_github_route.storage_allowed_v2(text,text,text,uuid)','EXECUTE')
 OR has_function_privilege('anon','engine_v2_mike_github_route.storage_allowed_v2(text,text,text,uuid)','EXECUTE')
 THEN RAISE EXCEPTION 'managed storage authority prerequisites not established'; END IF;
END $$;
-- BEGIN EXACT EIGHT POLICY STATEMENTS
CREATE POLICY mike_route_create ON storage.objects FOR INSERT TO authenticated
 WITH CHECK(engine_v2_mike_github_route.storage_allowed_v2(bucket_id,name,'write',(SELECT auth.uid())));
CREATE POLICY mike_route_read ON storage.objects FOR SELECT TO authenticated
 USING(engine_v2_mike_github_route.storage_allowed_v2(bucket_id,name,'read',(SELECT auth.uid())));
CREATE POLICY mike_route_create_guard ON storage.objects AS RESTRICTIVE FOR INSERT TO authenticated
 WITH CHECK(bucket_id IS DISTINCT FROM 'alpha-v2-mike-evidence' OR name NOT LIKE 'review-fresh/%' OR engine_v2_mike_github_route.storage_allowed_v2(bucket_id,name,'write',(SELECT auth.uid())));
CREATE POLICY mike_route_read_guard ON storage.objects AS RESTRICTIVE FOR SELECT TO authenticated
 USING(bucket_id IS DISTINCT FROM 'alpha-v2-mike-evidence' OR name NOT LIKE 'review-fresh/%' OR engine_v2_mike_github_route.storage_allowed_v2(bucket_id,name,'read',(SELECT auth.uid())));
CREATE POLICY mike_route_update_guard ON storage.objects AS RESTRICTIVE FOR UPDATE TO PUBLIC
 USING(bucket_id IS DISTINCT FROM 'alpha-v2-mike-evidence' OR name NOT LIKE 'review-fresh/%')
 WITH CHECK(bucket_id IS DISTINCT FROM 'alpha-v2-mike-evidence' OR name NOT LIKE 'review-fresh/%');
CREATE POLICY mike_route_delete_guard ON storage.objects AS RESTRICTIVE FOR DELETE TO PUBLIC
 USING(bucket_id IS DISTINCT FROM 'alpha-v2-mike-evidence' OR name NOT LIKE 'review-fresh/%');
-- Anonymous access must stay denied even if a permissive policy is added.
CREATE POLICY mike_route_anon_create_guard ON storage.objects AS RESTRICTIVE FOR INSERT TO anon
 WITH CHECK(bucket_id IS DISTINCT FROM 'alpha-v2-mike-evidence' OR name NOT LIKE 'review-fresh/%');
CREATE POLICY mike_route_anon_read_guard ON storage.objects AS RESTRICTIVE FOR SELECT TO anon
 USING(bucket_id IS DISTINCT FROM 'alpha-v2-mike-evidence' OR name NOT LIKE 'review-fresh/%');
-- END EXACT EIGHT POLICY STATEMENTS
COMMIT;
