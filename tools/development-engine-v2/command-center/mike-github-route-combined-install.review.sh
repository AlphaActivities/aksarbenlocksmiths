#!/usr/bin/env bash
set -euo pipefail
test "$PGHOST" = localhost
test "$PGUSER" = postgres
test "$PGDATABASE" = postgres
p=tools/development-engine-v2
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
psql -X -v ON_ERROR_STOP=1 <<'SQL'
CREATE ROLE authenticated NOLOGIN NOBYPASSRLS;
CREATE ROLE anon NOLOGIN NOBYPASSRLS;
CREATE ROLE route_dormant_migrator LOGIN CREATEROLE NOSUPERUSER BYPASSRLS PASSWORD 'fixture';
CREATE ROLE fixture_legacy_capacity_owner NOLOGIN NOINHERIT NOCREATEROLE NOSUPERUSER NOBYPASSRLS;
GRANT fixture_legacy_capacity_owner TO route_dormant_migrator WITH ADMIN TRUE, SET FALSE, INHERIT FALSE;
GRANT CREATE ON DATABASE postgres TO route_dormant_migrator;
CREATE SCHEMA engine_v2_mike_capacity;
CREATE TABLE engine_v2_mike_capacity.state(singleton bool PRIMARY KEY, enabled bool, retired bool, pin text, batch_id text);
INSERT INTO engine_v2_mike_capacity.state VALUES(true,false,false,NULL,NULL);
CREATE TABLE engine_v2_mike_capacity.batch(id text PRIMARY KEY);
CREATE TABLE engine_v2_mike_capacity.reservation(id text PRIMARY KEY);
CREATE TABLE engine_v2_mike_capacity.installation_receipt(permit_id text PRIMARY KEY);
INSERT INTO engine_v2_mike_capacity.installation_receipt VALUES('synthetic-old-consumed');
ALTER SCHEMA engine_v2_mike_capacity OWNER TO fixture_legacy_capacity_owner;
ALTER TABLE engine_v2_mike_capacity.state OWNER TO fixture_legacy_capacity_owner;
ALTER TABLE engine_v2_mike_capacity.batch OWNER TO fixture_legacy_capacity_owner;
ALTER TABLE engine_v2_mike_capacity.reservation OWNER TO fixture_legacy_capacity_owner;
ALTER TABLE engine_v2_mike_capacity.installation_receipt OWNER TO fixture_legacy_capacity_owner;
GRANT USAGE ON SCHEMA engine_v2_mike_capacity TO route_dormant_migrator;
GRANT SELECT ON ALL TABLES IN SCHEMA engine_v2_mike_capacity TO route_dormant_migrator;
CREATE SCHEMA storage;
CREATE TABLE storage.buckets(id text PRIMARY KEY,public bool NOT NULL);
INSERT INTO storage.buckets VALUES('alpha-v2-mike-evidence',false);
CREATE TABLE storage.objects(bucket_id text NOT NULL,name text NOT NULL,PRIMARY KEY(bucket_id,name));
INSERT INTO storage.objects VALUES('alpha-v2-mike-evidence','historical-fixture.png');
ALTER TABLE storage.objects ENABLE ROW LEVEL SECURITY;
GRANT USAGE ON SCHEMA storage TO route_dormant_migrator,authenticated,anon;
GRANT SELECT,INSERT,UPDATE,DELETE ON storage.objects TO authenticated,anon;
CREATE POLICY historical_fixture_read ON storage.objects FOR SELECT TO authenticated USING(bucket_id='alpha-v2-mike-evidence');
CREATE POLICY historical_fixture_insert ON storage.objects FOR INSERT TO authenticated WITH CHECK(bucket_id='alpha-v2-mike-evidence');
-- This is an intentionally synthetic equivalent of storage DDL authority, NOT the managed extension.
ALTER TABLE storage.buckets OWNER TO route_dormant_migrator;
ALTER TABLE storage.objects OWNER TO route_dormant_migrator;
CREATE SCHEMA auth;
CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$ SELECT '11111111-1111-1111-1111-111111111111'::uuid $$;
GRANT USAGE ON SCHEMA auth TO route_dormant_migrator,authenticated;
GRANT EXECUTE ON FUNCTION auth.uid() TO route_dormant_migrator,authenticated;
SQL
# Mirror both observed legacy membership rows: ADMIN-only plus inert
# self-grant. No capability remains, and the transaction compares both rows.
PGUSER=route_dormant_migrator psql -X -v ON_ERROR_STOP=1 <<'SQL'
GRANT fixture_legacy_capacity_owner TO CURRENT_USER WITH SET TRUE, INHERIT FALSE;
REVOKE SET OPTION FOR fixture_legacy_capacity_owner FROM CURRENT_USER;
SQL
test "$(psql -X -Atq -c "SELECT count(*) FROM pg_auth_members WHERE roleid='fixture_legacy_capacity_owner'::regrole AND member='route_dormant_migrator'::regrole AND NOT set_option AND NOT inherit_option")" = 2
node --test "$p/protected-runner/mike-route-combined-install.review.test.mjs"
node "$p/protected-runner/mike-route-combined-install.review.test.mjs" --emit-fixture "$work/install.sql"
read -r permit manifest package < "$work/install.sql.receipt"
printf '%s  %s\n' "$package" "$work/install.sql" | sha256sum -c -
# The old owner membership and schema/policy collision must remain unchanged.
absent(){
 test "$(psql -X -Atq -c "SELECT count(*) FROM pg_namespace WHERE nspname='engine_v2_mike_github_route'")" = 0
 test "$(psql -X -Atq -c "SELECT count(*) FROM pg_roles WHERE rolname IN ('mike_route_owner','mike_route_claim','mike_route_observe','mike_route_mediator')")" = 0
 test "$(psql -X -Atq -c "SELECT pg_has_role('route_dormant_migrator','fixture_legacy_capacity_owner','SET') OR pg_has_role('route_dormant_migrator','fixture_legacy_capacity_owner','USAGE')")" = f
}
psql -X -v ON_ERROR_STOP=1 -c "CREATE POLICY mike_route_read ON storage.objects FOR SELECT TO authenticated USING(false)"
if PGUSER=route_dormant_migrator psql -X -v ON_ERROR_STOP=1 -f "$work/install.sql" >"$work/reject.log" 2>&1; then exit 1; fi
grep -F 'route policy collision' "$work/reject.log"
absent
test "$(psql -X -Atq -c "SELECT count(*) FROM pg_policy WHERE polrelid='storage.objects'::regclass AND polname='mike_route_read'")" = 1
psql -X -v ON_ERROR_STOP=1 -c "DROP POLICY mike_route_read ON storage.objects"
# Deliberate fault after the exact source-pinned policy DDL and receipt insertion.
# This altered text is only sent to this disposable database to prove rollback.
sed '/^COMMIT;$/i SELECT 1\/0;' "$work/install.sql" >"$work/rollback.sql"
if PGUSER=route_dormant_migrator psql -X -v ON_ERROR_STOP=1 -f "$work/rollback.sql" >"$work/reject.log" 2>&1; then exit 1; fi
grep -F 'division by zero' "$work/reject.log"
absent
test "$(psql -X -Atq -c "SELECT count(*) FROM pg_policy WHERE polrelid='storage.objects'::regclass AND left(polname::text,11)='mike_route_'")" = 0
printf '%s  %s\n' "$package" "$work/install.sql" | sha256sum -c -
PGUSER=route_dormant_migrator psql -X -v ON_ERROR_STOP=1 -f "$work/install.sql"
if PGUSER=route_dormant_migrator psql -X -v ON_ERROR_STOP=1 -f "$work/install.sql" >"$work/reject.log" 2>&1; then exit 1; fi
grep -E 'route namespace or role collision|route policy collision' "$work/reject.log"
test "$(psql -X -Atq -c "SELECT count(*) FROM engine_v2_mike_github_route.combined_install_receipt WHERE permit_id='$permit' AND manifest_digest='$manifest' AND scope='fixture-install-disabled-8019-combined-v2'")" = 1
psql -X -v ON_ERROR_STOP=1 <<'SQL'
DO $$ DECLARE n oid:='engine_v2_mike_github_route'::regnamespace; BEGIN
 IF (SELECT count(*) FROM pg_class WHERE relnamespace=n AND relkind='r' AND relrowsecurity AND relforcerowsecurity AND relowner='mike_route_owner'::regrole)<>6
 OR (SELECT count(*) FROM pg_proc WHERE pronamespace=n AND prosecdef AND proowner='mike_route_owner'::regrole)<>10
 OR (SELECT count(*) FROM pg_policy WHERE polrelid='storage.objects'::regclass AND left(polname::text,11)='mike_route_')<>8
 OR (SELECT count(*) FROM pg_policy WHERE polrelid='storage.objects'::regclass AND left(polname::text,11)<>'mike_route_')<>2
 OR has_schema_privilege('route_dormant_migrator','engine_v2_mike_github_route','USAGE')
 OR has_table_privilege('authenticated','engine_v2_mike_github_route.storage_identity','SELECT')
 OR has_function_privilege('authenticated','engine_v2_mike_github_route.storage_allowed(text,text,text)','EXECUTE')
 OR NOT has_function_privilege('authenticated','engine_v2_mike_github_route.storage_allowed_v2(text,text,text,uuid)','EXECUTE')
 OR has_function_privilege('anon','engine_v2_mike_github_route.storage_allowed_v2(text,text,text,uuid)','EXECUTE')
 OR EXISTS(SELECT 1 FROM engine_v2_mike_github_route.reservation)
 OR EXISTS(SELECT 1 FROM engine_v2_mike_github_route.operation)
 OR EXISTS(SELECT 1 FROM engine_v2_mike_github_route.storage_scope)
 OR NOT EXISTS(SELECT 1 FROM engine_v2_mike_github_route.storage_identity WHERE singleton AND approved_session IS NULL AND approved_session_oid IS NULL)
 OR NOT EXISTS(SELECT 1 FROM engine_v2_mike_github_route.installation WHERE singleton AND NOT enabled)
 OR (SELECT count(*) FROM engine_v2_mike_capacity.installation_receipt)<>1
 THEN RAISE EXCEPTION 'combined dormant fixture invariant failed'; END IF;
END $$;
SET ROLE authenticated;
DO $$ BEGIN
 IF (SELECT count(*) FROM storage.objects WHERE name='historical-fixture.png')<>1 THEN RAISE EXCEPTION 'historical fixture missing'; END IF;
 BEGIN INSERT INTO storage.objects VALUES('alpha-v2-mike-evidence','review-fresh/forbidden.png');
 RAISE EXCEPTION 'dormant write admitted'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
END $$;
RESET ROLE;
SELECT 'PASS: exact combined fixture receipt and eight policies atomic rollback, replay denied, six FORCE RLS tables, ten definer functions, no fresh write/activation, legacy preserved';
SQL
