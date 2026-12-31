-- REVIEW ONLY. Do not run against a live project until a separate source-bound
-- installation grant and supported provider authority are independently verified.
-- This file neither grants role membership nor enables the route.
BEGIN;
SET LOCAL search_path=pg_catalog,pg_temp;
DO $$ BEGIN
 IF current_database()<>'postgres'
 OR NOT EXISTS(SELECT 1 FROM pg_class WHERE oid='storage.objects'::regclass AND relrowsecurity AND relowner=current_user::regrole)
 OR NOT EXISTS(SELECT 1 FROM storage.buckets WHERE id='alpha-v2-mike-evidence' AND public IS FALSE)
 OR EXISTS(SELECT 1 FROM storage.objects WHERE bucket_id='alpha-v2-mike-evidence' AND name LIKE 'review-fresh/%')
 OR to_regprocedure('engine_v2_mike_github_route.storage_allowed(text,text,text)') IS NULL
 OR NOT has_schema_privilege('authenticated','engine_v2_mike_github_route','USAGE')
 OR NOT has_function_privilege('authenticated','engine_v2_mike_github_route.storage_allowed(text,text,text)','EXECUTE')
 OR NOT has_schema_privilege('mike_route_owner','auth','USAGE')
 OR NOT has_function_privilege('mike_route_owner','auth.uid()','EXECUTE')
 THEN RAISE EXCEPTION 'route storage policy prerequisites not established'; END IF;
END $$;
CREATE POLICY mike_route_create ON storage.objects FOR INSERT TO authenticated
 WITH CHECK(engine_v2_mike_github_route.storage_allowed(bucket_id,name,'write'));
CREATE POLICY mike_route_read ON storage.objects FOR SELECT TO authenticated
 USING(engine_v2_mike_github_route.storage_allowed(bucket_id,name,'read'));
CREATE POLICY mike_route_create_guard ON storage.objects AS RESTRICTIVE FOR INSERT TO authenticated
 WITH CHECK(bucket_id IS DISTINCT FROM 'alpha-v2-mike-evidence' OR name NOT LIKE 'review-fresh/%' OR engine_v2_mike_github_route.storage_allowed(bucket_id,name,'write'));
CREATE POLICY mike_route_read_guard ON storage.objects AS RESTRICTIVE FOR SELECT TO authenticated
 USING(bucket_id IS DISTINCT FROM 'alpha-v2-mike-evidence' OR name NOT LIKE 'review-fresh/%' OR engine_v2_mike_github_route.storage_allowed(bucket_id,name,'read'));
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
COMMIT;
