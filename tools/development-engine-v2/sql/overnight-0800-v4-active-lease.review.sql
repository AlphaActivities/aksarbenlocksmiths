CREATE FUNCTION engine_v2.overnight_0800_v4_active_lease(
 p_approval text,p_manifest text,p_candidate text,p_digest text,p_browser_run bigint,p_lease uuid
) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'pg_catalog' AS $$
 SELECT EXISTS (
  SELECT FROM engine_v2.overnight_0800_v4_execution
  WHERE approval_commit=p_approval AND manifest_digest=p_manifest AND enabled AND revision=1
   AND candidate_commit=p_candidate AND candidate_digest=p_digest
   AND browser_run_id=p_browser_run AND lease=p_lease AND receipt IS NULL
   AND now() >= '2026-12-09T02:00:00Z'::timestamptz
   AND now() < '2026-12-09T18:00:00Z'::timestamptz
 );
$$;
REVOKE ALL ON FUNCTION engine_v2.overnight_0800_v4_active_lease(text,text,text,text,bigint,uuid)
 FROM PUBLIC,anon,authenticated,service_role,alpha_v2_standing_provisioner;
GRANT EXECUTE ON FUNCTION engine_v2.overnight_0800_v4_active_lease(text,text,text,text,bigint,uuid)
 TO alpha_v2_runner;
