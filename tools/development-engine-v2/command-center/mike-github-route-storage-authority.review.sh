#!/usr/bin/env bash
set -euo pipefail
test "${PGHOST:-}" = localhost
test "${PGUSER:-}" = postgres
test "${PGDATABASE:-}" = postgres
p=tools/development-engine-v2/command-center
log=$(mktemp)
body=$(mktemp)
trap 'rm -f "$log" "$body"' EXIT
psql -X -v ON_ERROR_STOP=1 <<'SQL'
DO $$ BEGIN
 IF NOT EXISTS(SELECT 1 FROM pg_roles WHERE rolname='mike_provider_reader_fixture')
 OR NOT EXISTS(SELECT 1 FROM pg_roles WHERE rolname='route_dormant_migrator')
 OR NOT EXISTS(SELECT 1 FROM engine_v2_mike_github_route.reservation WHERE revoked)
 THEN RAISE EXCEPTION 'disposable predecessor fixture required'; END IF;
END $$;
UPDATE engine_v2_mike_github_route.installation SET enabled=false;
CREATE ROLE supabase_storage_admin NOLOGIN;
CREATE ROLE mike_provider_mediated_fixture LOGIN INHERIT NOBYPASSRLS PASSWORD 'fixture' IN ROLE authenticated;
-- Remove only earlier disposable fixture policies and synthetic fresh metadata.
DROP POLICY mike_route_create ON storage.objects;
DROP POLICY mike_route_read ON storage.objects;
DROP POLICY mike_route_create_guard ON storage.objects;
DROP POLICY mike_route_read_guard ON storage.objects;
DROP POLICY mike_route_update_guard ON storage.objects;
DROP POLICY mike_route_delete_guard ON storage.objects;
DROP POLICY mike_route_anon_create_guard ON storage.objects;
DROP POLICY mike_route_anon_read_guard ON storage.objects;
DELETE FROM storage.objects WHERE name LIKE 'review-fresh/%';
REVOKE USAGE ON SCHEMA auth FROM mike_route_owner;
REVOKE EXECUTE ON FUNCTION auth.uid() FROM mike_route_owner;
SET ROLE mike_route_owner;
REVOKE EXECUTE ON FUNCTION engine_v2_mike_github_route.storage_allowed(text,text,text) FROM authenticated;
RESET ROLE;
GRANT USAGE ON SCHEMA auth TO authenticated;
GRANT EXECUTE ON FUNCTION auth.uid() TO authenticated;
-- Fixture reproduces the native claim interface; not a signed JWT verifier.
CREATE OR REPLACE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE SET search_path=pg_catalog AS $$
 SELECT COALESCE(NULLIF(current_setting('request.jwt.claim.sub',true),''),
  NULLIF(current_setting('request.jwt.claims',true),'')::jsonb->>'sub')::uuid
$$;
SQL
# Source bytes of the core are used, not a mock. Managed delegation is absent.
{ printf 'BEGIN; SET LOCAL ROLE mike_route_owner;\n'; cat "$p/mike-github-route-storage-authority-core.review.sql"; printf '\nCOMMIT;\n'; } | psql -X -v ON_ERROR_STOP=1
if psql -X -v ON_ERROR_STOP=1 -f "$p/mike-github-route-storage-authority-policies.review.sql" >"$log" 2>&1; then exit 1; fi
grep 'managed storage authority prerequisites not established' "$log"
# The extension is not present locally. Execute the exact eight statements only
# as the disposable storage table owner; do NOT simulate a live provider grant.
sed -n '/^-- BEGIN EXACT EIGHT POLICY STATEMENTS$/,/^-- END EXACT EIGHT POLICY STATEMENTS$/p' "$p/mike-github-route-storage-authority-policies.review.sql" >"$body"
test "$(grep -c '^CREATE POLICY ' "$body")" = 8
psql -X -v ON_ERROR_STOP=1 -f "$body"
psql -X -v ON_ERROR_STOP=1 <<'SQL'
DO $$ BEGIN
 IF has_schema_privilege('mike_route_owner','auth','USAGE')
 OR has_function_privilege('anon','engine_v2_mike_github_route.storage_allowed_v2(text,text,text,uuid)','EXECUTE')
 OR has_function_privilege('authenticated','engine_v2_mike_github_route.storage_allowed(text,text,text)','EXECUTE')
 OR has_table_privilege('authenticated','engine_v2_mike_github_route.storage_identity','SELECT')
 THEN RAISE EXCEPTION 'unexpected identity privileges'; END IF;
END $$;
INSERT INTO storage.objects SELECT 'alpha-v2-mike-evidence',object_key FROM engine_v2_mike_github_route.storage_scope;
-- Synthetic-only future state, never used in the dormant installation.
UPDATE engine_v2_mike_github_route.installation SET enabled=true;
UPDATE engine_v2_mike_github_route.reservation SET revoked=false,expires_at=clock_timestamp()+interval '10 min';
UPDATE engine_v2_mike_github_route.storage_scope SET expires_at=clock_timestamp()+interval '10 min';
\connect postgres mike_provider_mediated_fixture
SET request.jwt.claim.sub='22222222-2222-2222-2222-222222222222';
DO $$ BEGIN IF EXISTS(SELECT 1 FROM storage.objects WHERE name LIKE 'review-fresh/%') THEN RAISE EXCEPTION 'empty identity gate allowed'; END IF;
 IF NOT EXISTS(SELECT 1 FROM storage.objects WHERE name='historical-fixture.png') THEN RAISE EXCEPTION 'historical object hidden'; END IF;
END $$;
\connect postgres postgres
-- Even the owner cannot set the dormant identity gate without a new DDL change.
DO $$ BEGIN
 BEGIN UPDATE engine_v2_mike_github_route.storage_identity SET approved_session='mike_provider_mediated_fixture'; RAISE EXCEPTION 'identity gate mutable'; EXCEPTION WHEN check_violation THEN NULL; END;
END $$;
ALTER TABLE engine_v2_mike_github_route.storage_identity DROP CONSTRAINT identity_dormant_no_provider;
UPDATE engine_v2_mike_github_route.storage_identity SET approved_session='mike_provider_mediated_fixture',approved_session_oid='mike_provider_mediated_fixture'::regrole::oid;
\connect postgres mike_provider_reader_fixture
SET request.jwt.claim.sub='22222222-2222-2222-2222-222222222222';
DO $$ BEGIN
 IF EXISTS(SELECT 1 FROM storage.objects WHERE name LIKE 'review-fresh/%') THEN RAISE EXCEPTION 'untrusted SQL login spoofed reader'; END IF;
 IF NOT EXISTS(SELECT 1 FROM storage.objects WHERE name='historical-fixture.png') THEN RAISE EXCEPTION 'historical access changed'; END IF;
END $$;
\connect postgres mike_provider_mediated_fixture
DO $$ DECLARE k text:='review-fresh/'||repeat('f',64)||'/before/5881856e33b53e849c36d0ba1b9c598ed49f4388/11111111-1111-1111-1111-111111111111/390.png'; reader uuid:='22222222-2222-2222-2222-222222222222'; writer uuid:='11111111-1111-1111-1111-111111111111'; BEGIN
 IF engine_v2_mike_github_route.storage_allowed_v2('alpha-v2-mike-evidence',k,'read',reader) THEN RAISE EXCEPTION 'missing claims admitted'; END IF;
 PERFORM set_config('request.jwt.claim.sub','invalid',true);
 IF engine_v2_mike_github_route.storage_allowed_v2('alpha-v2-mike-evidence',k,'read',reader) THEN RAISE EXCEPTION 'invalid uuid admitted'; END IF;
 PERFORM set_config('request.jwt.claim.sub',reader::text,true);
 PERFORM set_config('request.jwt.claims','{invalid',true);
 IF engine_v2_mike_github_route.storage_allowed_v2('alpha-v2-mike-evidence',k,'read',reader) THEN RAISE EXCEPTION 'invalid JSON admitted'; END IF;
 PERFORM set_config('request.jwt.claims','[]',true);
 IF engine_v2_mike_github_route.storage_allowed_v2('alpha-v2-mike-evidence',k,'read',reader) THEN RAISE EXCEPTION 'nonobject JSON admitted'; END IF;
 PERFORM set_config('request.jwt.claims',json_build_object('sub',writer::text)::text,true);
 IF engine_v2_mike_github_route.storage_allowed_v2('alpha-v2-mike-evidence',k,'read',reader) THEN RAISE EXCEPTION 'conflicting claims admitted'; END IF;
 PERFORM set_config('request.jwt.claims',json_build_object('sub',reader::text)::text,true);
 IF engine_v2_mike_github_route.storage_allowed_v2('alpha-v2-mike-evidence',k,'read',writer) THEN RAISE EXCEPTION 'forged actor admitted'; END IF;
 IF NOT engine_v2_mike_github_route.storage_allowed_v2('alpha-v2-mike-evidence',k,'read',reader) THEN RAISE EXCEPTION 'valid reader denied'; END IF;
 IF (SELECT count(*) FROM storage.objects WHERE name=k)<>1 THEN RAISE EXCEPTION 'native actor RLS denied'; END IF;
 IF engine_v2_mike_github_route.storage_allowed_v2('alpha-v2-mike-evidence',k,'write',reader) THEN RAISE EXCEPTION 'reader write admitted'; END IF;
 PERFORM set_config('request.jwt.claim.sub','',true);
 IF NOT engine_v2_mike_github_route.storage_allowed_v2('alpha-v2-mike-evidence',k,'read',reader) THEN RAISE EXCEPTION 'JSON-only subject denied'; END IF;
 PERFORM set_config('request.jwt.claim.sub',reader::text,true);
 PERFORM set_config('request.jwt.claims','',true);
 IF NOT engine_v2_mike_github_route.storage_allowed_v2('alpha-v2-mike-evidence',k,'read',reader) THEN RAISE EXCEPTION 'legacy-only subject denied'; END IF;
 END $$;
\connect postgres postgres
UPDATE engine_v2_mike_github_route.storage_identity SET approved_session_oid=0;
\connect postgres mike_provider_mediated_fixture
SET request.jwt.claim.sub='22222222-2222-2222-2222-222222222222';
DO $$ BEGIN IF EXISTS(SELECT 1 FROM storage.objects WHERE name LIKE 'review-fresh/%') THEN RAISE EXCEPTION 'wrong role OID admitted'; END IF; END $$;
\connect postgres postgres
UPDATE engine_v2_mike_github_route.storage_identity SET approved_session_oid='mike_provider_mediated_fixture'::regrole::oid;
DELETE FROM storage.objects WHERE name LIKE 'review-fresh/%';
UPDATE engine_v2_mike_github_route.operation SET terminal_at=NULL,terminal_digest=NULL WHERE slot=12;
UPDATE engine_v2_mike_github_route.operation SET claimed_at=NULL,jti_digest=NULL,binding_digest=NULL,lease_digest=NULL,observed_at=NULL,consumed_at=NULL,request_digest=NULL WHERE slot=13;
\connect postgres mike_provider_mediated_fixture
SET request.jwt.claim.sub='11111111-1111-1111-1111-111111111111';
DO $$ DECLARE k text:='review-fresh/'||repeat('f',64)||'/before/5881856e33b53e849c36d0ba1b9c598ed49f4388/11111111-1111-1111-1111-111111111111/390.png'; BEGIN
 INSERT INTO storage.objects VALUES('alpha-v2-mike-evidence',k);
 IF EXISTS(SELECT 1 FROM storage.objects WHERE name=k) THEN RAISE EXCEPTION 'writer read admitted'; END IF;
 BEGIN INSERT INTO storage.objects VALUES('alpha-v2-mike-evidence',replace(k,'390.png','820.png')); RAISE EXCEPTION 'wrong path admitted'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
END $$;
\connect postgres postgres
SELECT 'PASS: dormant identity gate, native-policy actor, separate claim consistency, untrusted login and role OID denial, managed authority hold, legacy preserved; provider JWT mediation NOT verified';
SQL
