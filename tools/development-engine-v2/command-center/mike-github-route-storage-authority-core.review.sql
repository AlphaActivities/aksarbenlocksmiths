-- Review-only companion to the pinned dormant route, NOT an approved migration.
-- Run inside a separately authorized source-bound transaction as the route owner.
-- Do not use caller-set GUCs alone as authentication. No live session is assumed.
DO $$ BEGIN
 IF current_user<>'mike_route_owner'
 OR NOT EXISTS(SELECT 1 FROM engine_v2_mike_github_route.installation WHERE singleton AND NOT enabled)
 OR EXISTS(SELECT 1 FROM engine_v2_mike_github_route.reservation WHERE NOT revoked)
 OR to_regclass('engine_v2_mike_github_route.storage_identity') IS NOT NULL
 OR to_regprocedure('engine_v2_mike_github_route.storage_allowed_v2(text,text,text,uuid)') IS NOT NULL
 OR has_function_privilege('authenticated','engine_v2_mike_github_route.storage_allowed(text,text,text)','EXECUTE')
 THEN RAISE EXCEPTION 'dormant identity companion prerequisites not established'; END IF;
END $$;
CREATE TABLE engine_v2_mike_github_route.storage_identity(
 singleton boolean PRIMARY KEY CHECK(singleton), approved_session name, approved_session_oid oid,
 CONSTRAINT identity_dormant_no_provider CHECK(approved_session IS NULL AND approved_session_oid IS NULL)
);
INSERT INTO engine_v2_mike_github_route.storage_identity VALUES(true,NULL,NULL);
ALTER TABLE engine_v2_mike_github_route.storage_identity ENABLE ROW LEVEL SECURITY;
ALTER TABLE engine_v2_mike_github_route.storage_identity FORCE ROW LEVEL SECURITY;
CREATE POLICY owner_only ON engine_v2_mike_github_route.storage_identity TO mike_route_owner USING(true) WITH CHECK(true);
REVOKE ALL ON engine_v2_mike_github_route.storage_identity FROM PUBLIC,authenticated,anon;
CREATE FUNCTION engine_v2_mike_github_route.storage_allowed_v2(b text,k text,a text,actor uuid)
RETURNS boolean LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
DECLARE legacy_sub text; claims_text text; claims jsonb; claims_sub text;
BEGIN
 IF b IS DISTINCT FROM 'alpha-v2-mike-evidence' OR a IS NULL OR a NOT IN ('write','read')
 OR NOT EXISTS(SELECT 1 FROM engine_v2_mike_github_route.installation WHERE singleton AND enabled) THEN RETURN false; END IF;
 -- The policy supplies native auth.uid(), but this is not independent authentication.
 -- A pinned provider-mediated session is also mandatory; the installed gate is empty.
 IF actor IS NULL OR NOT EXISTS(SELECT 1 FROM engine_v2_mike_github_route.storage_identity WHERE singleton AND approved_session=session_user AND approved_session_oid=session_user::regrole::oid) THEN RETURN false; END IF;
 legacy_sub:=NULLIF(current_setting('request.jwt.claim.sub',true),'');
 claims_text:=NULLIF(current_setting('request.jwt.claims',true),'');
 IF claims_text IS NOT NULL THEN
   claims:=claims_text::jsonb;
   IF jsonb_typeof(claims) IS DISTINCT FROM 'object' OR jsonb_typeof(claims->'sub') IS DISTINCT FROM 'string' THEN RETURN false; END IF;
   claims_sub:=claims->>'sub';
 END IF;
 IF legacy_sub IS NULL AND claims_sub IS NULL THEN RETURN false; END IF;
 IF (legacy_sub IS NOT NULL AND legacy_sub::uuid IS DISTINCT FROM actor)
 OR (claims_sub IS NOT NULL AND claims_sub::uuid IS DISTINCT FROM actor) THEN RETURN false; END IF;
 RETURN EXISTS(
  SELECT 1 FROM engine_v2_mike_github_route.storage_scope s
  JOIN engine_v2_mike_github_route.reservation r ON r.plan_digest=s.plan_digest AND r.grant_digest=s.grant_digest
  JOIN engine_v2_mike_github_route.operation c ON c.slot=s.capture_slot AND c.kind='capture-phase' AND c.digest=s.capture_operation_digest
  JOIN engine_v2_mike_github_route.operation w ON w.slot=s.write_slot AND w.kind='private-create' AND w.digest=s.write_operation_digest
  JOIN engine_v2_mike_github_route.operation q ON q.slot=s.read_slot AND q.kind='private-read' AND q.digest=s.read_operation_digest
  JOIN engine_v2_mike_github_route.operation o ON o.slot=CASE WHEN a='write' THEN s.write_slot ELSE s.read_slot END
  WHERE k=s.object_key AND NOT r.revoked AND NOT s.revoked AND r.expires_at>statement_timestamp() AND s.expires_at>statement_timestamp()
  AND c.terminal_at IS NOT NULL AND c.terminal_digest=s.capture_terminal_digest
  AND o.claimed_at IS NOT NULL AND o.jti_digest IS NOT NULL AND o.binding_digest IS NOT NULL AND o.lease_digest IS NOT NULL
  AND o.observed_at>=o.claimed_at AND o.consumed_at>=o.observed_at AND o.terminal_at IS NULL
  AND NOT EXISTS(SELECT 1 FROM engine_v2_mike_github_route.operation prior WHERE prior.slot<o.slot AND prior.terminal_at IS NULL)
  AND ((a='write' AND actor=s.writer_id AND o.request_digest=s.write_request_digest)
    OR (a='read' AND actor=s.reader_id AND o.request_digest=s.read_request_digest AND w.terminal_at IS NOT NULL AND w.request_digest=s.write_request_digest)));
 EXCEPTION WHEN insufficient_privilege OR undefined_function OR invalid_schema_name OR invalid_text_representation THEN RETURN false;
END $$;

REVOKE ALL ON FUNCTION engine_v2_mike_github_route.storage_allowed_v2(text,text,text,uuid) FROM PUBLIC,anon;
GRANT USAGE ON SCHEMA engine_v2_mike_github_route TO authenticated;
GRANT EXECUTE ON FUNCTION engine_v2_mike_github_route.storage_allowed_v2(text,text,text,uuid) TO authenticated;
