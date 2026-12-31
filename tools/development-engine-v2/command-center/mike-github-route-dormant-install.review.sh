#!/usr/bin/env bash
set -euo pipefail
p=tools/development-engine-v2/command-center/mike-github-route-dormant-install.review.sql
# Disposable CI service only; the shapes match the existing dormant checkpoint,
# not its data or credentials. No live DSN is used.
test "${PGHOST:-}" = localhost
test "${PGUSER:-}" = postgres
test "${PGDATABASE:-}" = postgres
psql -X -v ON_ERROR_STOP=1 <<'SQL'
CREATE SCHEMA engine_v2_mike_capacity;
CREATE TABLE engine_v2_mike_capacity.state(singleton bool PRIMARY KEY,enabled bool,retired bool,pin text,batch_id text);
INSERT INTO engine_v2_mike_capacity.state VALUES(true,false,false,NULL,NULL);
CREATE TABLE engine_v2_mike_capacity.batch(id text PRIMARY KEY);
CREATE TABLE engine_v2_mike_capacity.reservation(id text PRIMARY KEY);
CREATE TABLE engine_v2_mike_capacity.installation_receipt(permit_id text PRIMARY KEY);
INSERT INTO engine_v2_mike_capacity.installation_receipt VALUES('synthetic-old-consumed');
CREATE ROLE fixture_legacy_capacity_owner NOLOGIN NOINHERIT NOCREATEROLE NOSUPERUSER NOBYPASSRLS;
ALTER SCHEMA engine_v2_mike_capacity OWNER TO fixture_legacy_capacity_owner;
ALTER TABLE engine_v2_mike_capacity.state OWNER TO fixture_legacy_capacity_owner;
ALTER TABLE engine_v2_mike_capacity.batch OWNER TO fixture_legacy_capacity_owner;
ALTER TABLE engine_v2_mike_capacity.reservation OWNER TO fixture_legacy_capacity_owner;
ALTER TABLE engine_v2_mike_capacity.installation_receipt OWNER TO fixture_legacy_capacity_owner;
CREATE ROLE route_dormant_migrator LOGIN CREATEROLE NOSUPERUSER BYPASSRLS PASSWORD 'fixture';
GRANT CREATE ON DATABASE postgres TO route_dormant_migrator;
GRANT USAGE ON SCHEMA engine_v2_mike_capacity,storage TO route_dormant_migrator;
GRANT SELECT ON ALL TABLES IN SCHEMA engine_v2_mike_capacity TO route_dormant_migrator;
GRANT SELECT ON storage.buckets TO route_dormant_migrator;
SQL
log=$(mktemp)
pkgdir=$(mktemp -d)
trap 'rm -f "$log"; rm -rf "$pkgdir"' EXIT
reject(){
 if PGUSER=route_dormant_migrator psql -X -v ON_ERROR_STOP=1 -f "$p" >"$log" 2>&1; then echo 'unexpected install success'; exit 1; fi
 grep -F "$1" "$log"
}
# Wrong legacy state must abort without leaving either schema or roles.
psql -X -v ON_ERROR_STOP=1 -c 'UPDATE engine_v2_mike_capacity.state SET enabled=true'
reject 'existing capacity ledger is not at dormant checkpoint'
test "$(psql -X -Atq -c "SELECT count(*) FROM pg_namespace WHERE nspname='engine_v2_mike_github_route'")" = 0
test "$(psql -X -Atq -c "SELECT count(*) FROM pg_roles WHERE rolname IN ('mike_route_owner','mike_route_claim','mike_route_observe','mike_route_mediator')")" = 0
psql -X -v ON_ERROR_STOP=1 -c 'UPDATE engine_v2_mike_capacity.state SET enabled=false'
if psql -X -v ON_ERROR_STOP=1 -f "$p" >"$log" 2>&1; then exit 1; fi
grep 'restricted route migration principal required' "$log"
# Verify the fixture signature and exact bytes before the first SQL submission.
node --test tools/development-engine-v2/protected-runner/mike-route-install-permit.review.test.mjs
node tools/development-engine-v2/protected-runner/mike-route-install-permit.review.test.mjs --emit-fixture "$pkgdir/install.sql"
read -r permit manifest package < "$pkgdir/install.sql.receipt"
printf '%s  %s\n' "$package" "$pkgdir/install.sql" | sha256sum -c -
# This restricted principal cannot acquire the required mutation-blocking locks yet.
# Actual production lock authority is NOT established by this disposable test.
psql -X -v ON_ERROR_STOP=1 -c 'GRANT SELECT ON storage.objects TO route_dormant_migrator'
if PGUSER=route_dormant_migrator psql -X -v ON_ERROR_STOP=1 -f "$pkgdir/install.sql" >"$log" 2>&1; then echo 'unexpected install without lock privilege'; exit 1; fi
grep -F 'fixture legacy lock authority absent or excessive' "$log"
test "$(psql -X -Atq -c "SELECT count(*) FROM pg_namespace WHERE nspname='engine_v2_mike_github_route'")" = 0
# Mirror the observed ADMIN-only membership shape on the synthetic legacy owner.
psql -X -v ON_ERROR_STOP=1 -c 'GRANT fixture_legacy_capacity_owner TO route_dormant_migrator WITH ADMIN TRUE, SET FALSE, INHERIT FALSE'
PGUSER=route_dormant_migrator psql -X -v ON_ERROR_STOP=1 <<'SQL'
GRANT fixture_legacy_capacity_owner TO CURRENT_USER WITH SET TRUE, INHERIT FALSE;
REVOKE SET OPTION FOR fixture_legacy_capacity_owner FROM CURRENT_USER;
SQL
test "$(PGUSER=route_dormant_migrator psql -X -Atq -c "SELECT pg_has_role(current_user,'fixture_legacy_capacity_owner','SET') OR pg_has_role(current_user,'fixture_legacy_capacity_owner','USAGE') OR has_table_privilege(current_user,'engine_v2_mike_capacity.state','UPDATE')")" = f
# Even with legacy ADMIN, lack of storage lock permission still aborts.
if PGUSER=route_dormant_migrator psql -X -v ON_ERROR_STOP=1 -f "$pkgdir/install.sql" >"$log" 2>&1; then exit 1; fi
grep -i 'permission denied' "$log"
test "$(psql -X -Atq -c "SELECT count(*) FROM pg_namespace WHERE nspname='engine_v2_mike_github_route'")" = 0
test "$(PGUSER=route_dormant_migrator psql -X -Atq -c "SELECT pg_has_role(current_user,'fixture_legacy_capacity_owner','SET')")" = f
# Synthetic storage lock authority only, matching the observed provider ACL shape.
psql -X -v ON_ERROR_STOP=1 -c 'GRANT UPDATE ON storage.buckets,storage.objects TO route_dormant_migrator'
# Deliberately altered test-only SQL, not submitted by the verified package path:
# abort after receipt insertion to demonstrate that receipt, schema and roles roll back together.
sed '/^COMMIT;$/i SELECT 1\/0;' "$pkgdir/install.sql" > "$pkgdir/rollback.sql"
if PGUSER=route_dormant_migrator psql -X -v ON_ERROR_STOP=1 -f "$pkgdir/rollback.sql" >"$log" 2>&1; then exit 1; fi
grep -F 'division by zero' "$log"
test "$(psql -X -Atq -c "SELECT count(*) FROM pg_namespace WHERE nspname='engine_v2_mike_github_route'")" = 0
test "$(psql -X -Atq -c "SELECT count(*) FROM pg_roles WHERE rolname IN ('mike_route_owner','mike_route_claim','mike_route_observe','mike_route_mediator')")" = 0
# Recheck exact approved fixture bytes and then apply once in the disposable DB.
printf '%s  %s\n' "$package" "$pkgdir/install.sql" | sha256sum -c -
PGUSER=route_dormant_migrator psql -X -v ON_ERROR_STOP=1 -f "$pkgdir/install.sql"
if PGUSER=route_dormant_migrator psql -X -v ON_ERROR_STOP=1 -f "$pkgdir/install.sql" >"$log" 2>&1; then exit 1; fi
grep -F 'route namespace or role collision' "$log"
test "$(psql -X -Atq -c "SELECT count(*) FROM engine_v2_mike_github_route.fixture_install_receipt WHERE permit_id='$permit' AND manifest_digest='$manifest' AND scope='fixture-install-disabled-8019'")" = 1
test "$(PGUSER=route_dormant_migrator psql -X -Atq -c "SELECT pg_has_role(current_user,'fixture_legacy_capacity_owner','SET') OR pg_has_role(current_user,'fixture_legacy_capacity_owner','USAGE') OR has_table_privilege(current_user,'engine_v2_mike_capacity.state','UPDATE')")" = f
# Revoke disposable lock-grant test privileges; legacy data/ACLs are not modified live.
psql -X -v ON_ERROR_STOP=1 -c 'REVOKE UPDATE ON storage.buckets,storage.objects FROM route_dormant_migrator; REVOKE SELECT ON storage.objects FROM route_dormant_migrator'
reject 'route namespace or role collision'
psql -X -v ON_ERROR_STOP=1 <<'SQL'
DO $$
DECLARE n oid:='engine_v2_mike_github_route'::regnamespace; r record; f record; allowed bool;
BEGIN
 IF (SELECT count(*) FROM pg_roles WHERE rolname IN ('mike_route_owner','mike_route_claim','mike_route_observe','mike_route_mediator') AND NOT rolcanlogin AND NOT rolsuper AND NOT rolbypassrls AND NOT rolcreaterole AND NOT rolcreatedb AND NOT rolreplication AND NOT rolinherit)<>4 THEN RAISE EXCEPTION 'role flags'; END IF;
 IF EXISTS(SELECT 1 FROM pg_auth_members m JOIN pg_roles p ON p.oid=m.roleid WHERE p.rolname IN ('mike_route_owner','mike_route_claim','mike_route_observe','mike_route_mediator') AND (m.member<>'route_dormant_migrator'::regrole OR m.set_option OR m.inherit_option)) THEN RAISE EXCEPTION 'runtime memberships'; END IF;
 IF (SELECT count(*) FROM pg_class WHERE relnamespace=n AND relkind='r' AND relrowsecurity AND relforcerowsecurity AND relowner='mike_route_owner'::regrole)<>5 THEN RAISE EXCEPTION 'table isolation'; END IF;
 IF (SELECT count(*) FROM pg_proc WHERE pronamespace=n AND prosecdef AND proowner='mike_route_owner'::regrole AND proconfig=ARRAY['search_path=pg_catalog, pg_temp'])<>9 THEN RAISE EXCEPTION 'RPC isolation'; END IF;
 FOR r IN SELECT oid,rolname FROM pg_roles WHERE rolname IN ('authenticated','mike_route_claim','mike_route_observe','mike_route_mediator','route_dormant_migrator') LOOP
  IF EXISTS(SELECT 1 FROM pg_class c WHERE c.relnamespace=n AND c.relkind='r' AND (has_table_privilege(r.oid,c.oid,'SELECT') OR has_table_privilege(r.oid,c.oid,'INSERT') OR has_table_privilege(r.oid,c.oid,'UPDATE') OR has_table_privilege(r.oid,c.oid,'DELETE'))) THEN RAISE EXCEPTION 'direct table privilege: %',r.rolname; END IF;
  FOR f IN SELECT oid,proname FROM pg_proc WHERE pronamespace=n LOOP
   allowed:=CASE r.rolname WHEN 'mike_route_claim' THEN f.proname IN ('claim','claim_broker') WHEN 'mike_route_observe' THEN f.proname IN ('observe','settle','settled','observe_broker') WHEN 'mike_route_mediator' THEN f.proname='consume_broker' ELSE false END;
   IF has_function_privilege(r.oid,f.oid,'EXECUTE')<>allowed THEN RAISE EXCEPTION 'RPC privilege: % %',r.rolname,f.proname; END IF;
  END LOOP;
 END LOOP;
 IF (SELECT count(*) FROM engine_v2_mike_capacity.state WHERE singleton AND NOT enabled AND NOT retired AND pin IS NULL AND batch_id IS NULL)<>1 OR EXISTS(SELECT 1 FROM engine_v2_mike_capacity.batch) OR EXISTS(SELECT 1 FROM engine_v2_mike_capacity.reservation) OR (SELECT count(*) FROM engine_v2_mike_capacity.installation_receipt WHERE permit_id='synthetic-old-consumed')<>1 THEN RAISE EXCEPTION 'legacy state changed'; END IF;
END $$;
SET ROLE mike_route_owner;
DO $$
DECLARE h text:=repeat('a',64);
BEGIN
 IF (SELECT count(*) FROM engine_v2_mike_github_route.installation WHERE singleton AND assignment='8019' AND NOT enabled AND schema_revision=1)<>1 THEN RAISE EXCEPTION 'installation state'; END IF;
 IF engine_v2_mike_github_route.storage_allowed('alpha-v2-mike-evidence','unbound','write') OR engine_v2_mike_github_route.reserve('{}',h) OR engine_v2_mike_github_route.claim(h,h,1,h) OR engine_v2_mike_github_route.observe(h,h,1,h) OR engine_v2_mike_github_route.settle(h,h,1,h,h) OR engine_v2_mike_github_route.settled(h,h,1,h,h) OR engine_v2_mike_github_route.claim_broker(h,h,1,h,h,h,h) OR engine_v2_mike_github_route.observe_broker(h,h,1,h,h,h,h) OR engine_v2_mike_github_route.consume_broker(h,h,1,h,h,h,h) THEN RAISE EXCEPTION 'dormant RPC accepted'; END IF;
 BEGIN UPDATE engine_v2_mike_github_route.installation SET enabled=true; RAISE EXCEPTION 'enabled'; EXCEPTION WHEN check_violation THEN NULL; END;
 BEGIN INSERT INTO engine_v2_mike_github_route.reservation(plan_digest,grant_digest,expires_at) VALUES(h,h,now()+interval '5 minutes'); RAISE EXCEPTION 'reserved'; EXCEPTION WHEN check_violation THEN NULL; END;
 BEGIN INSERT INTO engine_v2_mike_github_route.operation(slot,digest,kind,budget) VALUES(1,h,'deployment-proof',ARRAY[1,0,1,0,0,1,0]); RAISE EXCEPTION 'debit inserted'; EXCEPTION WHEN check_violation THEN NULL; END;
 IF EXISTS(SELECT 1 FROM engine_v2_mike_github_route.reservation) OR EXISTS(SELECT 1 FROM engine_v2_mike_github_route.operation) OR EXISTS(SELECT 1 FROM engine_v2_mike_github_route.storage_scope) THEN RAISE EXCEPTION 'unexpected work'; END IF;
END $$;
RESET ROLE;
SQL
echo 'PASS: signed fixture package, receipt rollback and replay denial, restricted PG17 dormant route installation, no runtime access, nine RPCs denied, no reservation/debit/activation, legacy checkpoint unchanged'
