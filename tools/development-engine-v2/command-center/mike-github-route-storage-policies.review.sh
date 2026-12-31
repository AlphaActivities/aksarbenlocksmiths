#!/usr/bin/env bash
set -euo pipefail
test "${PGHOST:-}" = localhost
test "${PGUSER:-}" = postgres
test "${PGDATABASE:-}" = postgres
p=tools/development-engine-v2/command-center
log=$(mktemp)
trap 'rm -f "$log"' EXIT
# Disposable service from earlier fixture only. Remove the earlier *fixture*
# policies to test the replacement in isolation. Never run on a live DSN.
psql -X -v ON_ERROR_STOP=1 <<'SQL'
DO $$ BEGIN
 IF NOT EXISTS(SELECT 1 FROM pg_roles WHERE rolname='mike_provider_writer_fixture') OR NOT EXISTS(SELECT 1 FROM pg_roles WHERE rolname='route_dormant_migrator') THEN RAISE EXCEPTION 'fixture required'; END IF;
 IF NOT EXISTS(SELECT 1 FROM pg_roles WHERE rolname='anon') THEN CREATE ROLE anon NOLOGIN; END IF;
END $$;
DELETE FROM storage.objects WHERE bucket_id='alpha-v2-mike-evidence' AND name LIKE 'review-fresh/%';
DROP POLICY mike_capture_create ON storage.objects;
DROP POLICY mike_capture_read ON storage.objects;
DROP POLICY mike_capture_create_guard ON storage.objects;
DROP POLICY mike_capture_read_guard ON storage.objects;
DROP POLICY mike_capture_update_guard ON storage.objects;
DROP POLICY mike_capture_delete_guard ON storage.objects;
SQL
if psql -X -v ON_ERROR_STOP=1 -f "$p/mike-github-route-storage-policies.review.sql" >"$log" 2>&1; then exit 1; fi
grep 'route storage policy prerequisites not established' "$log"
# Supabase's managed authority is not simulated as a live grant; this is
# exclusively the disposable PostgreSQL superuser establishing fixture ACLs.
psql -X -v ON_ERROR_STOP=1 <<'SQL'
GRANT USAGE ON SCHEMA auth TO mike_route_owner;
GRANT EXECUTE ON FUNCTION auth.uid() TO mike_route_owner;
SET ROLE mike_route_owner;
GRANT USAGE ON SCHEMA engine_v2_mike_github_route TO authenticated;
GRANT EXECUTE ON FUNCTION engine_v2_mike_github_route.storage_allowed(text,text,text) TO authenticated;
RESET ROLE;
SQL
psql -X -v ON_ERROR_STOP=1 -f "$p/mike-github-route-storage-policies.review.sql"
psql -X -v ON_ERROR_STOP=1 <<'SQL'
\connect postgres mike_provider_writer_fixture
DO $$ DECLARE k text:='review-fresh/'||repeat('f',64)||'/before/5881856e33b53e849c36d0ba1b9c598ed49f4388/11111111-1111-1111-1111-111111111111/390.png'; BEGIN
 IF (SELECT count(*) FROM storage.objects WHERE name='historical-fixture.png')<>1 THEN RAISE EXCEPTION 'historical access changed'; END IF;
 BEGIN INSERT INTO storage.objects VALUES('alpha-v2-mike-evidence',k); RAISE EXCEPTION 'dormant route allowed'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
END $$;
\connect postgres postgres
-- Synthetic-only activation: constraints remain intact in the actual candidate.
SET ROLE mike_route_owner;
ALTER TABLE engine_v2_mike_github_route.installation DROP CONSTRAINT installation_enabled_check;
ALTER TABLE engine_v2_mike_github_route.reservation DROP CONSTRAINT dormant_reservation_no_rows;
ALTER TABLE engine_v2_mike_github_route.operation DROP CONSTRAINT dormant_operation_no_rows;
ALTER TABLE engine_v2_mike_github_route.storage_scope DROP CONSTRAINT dormant_storage_no_rows;
UPDATE engine_v2_mike_github_route.installation SET enabled=true;
INSERT INTO engine_v2_mike_github_route.reservation(plan_digest,grant_digest,expires_at) VALUES(repeat('a',64),repeat('b',64),clock_timestamp()+interval '10 min');
INSERT INTO engine_v2_mike_github_route.operation(slot,digest,kind,budget,claimed_at,terminal_at,terminal_digest) VALUES(9,repeat('c',64),'capture-phase',ARRAY[1,0,1,0,0,1,0],clock_timestamp(),clock_timestamp(),repeat('d',64));
INSERT INTO engine_v2_mike_github_route.operation(slot,digest,kind,budget) VALUES(12,repeat('e',64),'private-create',ARRAY[1,100,1,0,0,100,0]),(13,repeat('f',64),'private-read',ARRAY[1,0,1,0,0,100,0]);
INSERT INTO engine_v2_mike_github_route.storage_scope(screenshot_slot,plan_digest,grant_digest,run_nonce,phase,commit_sha,version,width,object_key,writer_id,reader_id,capture_slot,write_slot,read_slot,capture_operation_digest,capture_terminal_digest,capture_proof_digest,manifest_digest,release_digest,png_digest,png_bytes,write_operation_digest,read_operation_digest,write_request_digest,read_request_digest,expires_at) VALUES(1,repeat('a',64),repeat('b',64),repeat('f',64),'before','5881856e33b53e849c36d0ba1b9c598ed49f4388','11111111-1111-1111-1111-111111111111',390,'review-fresh/'||repeat('f',64)||'/before/5881856e33b53e849c36d0ba1b9c598ed49f4388/11111111-1111-1111-1111-111111111111/390.png','11111111-1111-1111-1111-111111111111','22222222-2222-2222-2222-222222222222',9,12,13,repeat('c',64),repeat('d',64),repeat('1',64),repeat('2',64),repeat('3',64),repeat('4',64),100,repeat('e',64),repeat('f',64),repeat('5',64),repeat('6',64),clock_timestamp()+interval '10 min');
RESET ROLE;
SET ROLE mike_route_claim;
DO $$ BEGIN
 IF NOT engine_v2_mike_github_route.claim_broker(repeat('a',64),repeat('b',64),12,repeat('e',64),repeat('7',64),repeat('8',64),repeat('9',64)) THEN RAISE EXCEPTION 'claim failed'; END IF;
 IF engine_v2_mike_github_route.claim_broker(repeat('a',64),repeat('b',64),13,repeat('f',64),repeat('0',64),repeat('8',64),repeat('1',64)) THEN RAISE EXCEPTION 'read claimed before write terminal'; END IF;
END $$;
RESET ROLE;
\connect postgres mike_provider_writer_fixture
DO $$ BEGIN
 IF engine_v2_mike_github_route.storage_allowed('alpha-v2-mike-evidence','review-fresh/'||repeat('f',64)||'/before/5881856e33b53e849c36d0ba1b9c598ed49f4388/11111111-1111-1111-1111-111111111111/390.png','write') THEN RAISE EXCEPTION 'unconsumed write admitted'; END IF;
END $$;
\connect postgres postgres
SET ROLE mike_route_observe;
DO $$ BEGIN IF NOT engine_v2_mike_github_route.observe_broker(repeat('a',64),repeat('b',64),12,repeat('e',64),repeat('7',64),repeat('8',64),repeat('9',64)) THEN RAISE EXCEPTION 'observe failed'; END IF; END $$;
RESET ROLE;
SET ROLE mike_route_mediator;
DO $$ BEGIN
 IF NOT engine_v2_mike_github_route.consume_broker(repeat('a',64),repeat('b',64),12,repeat('e',64),repeat('9',64),repeat('8',64),repeat('5',64)) THEN RAISE EXCEPTION 'consume failed'; END IF;
 IF engine_v2_mike_github_route.consume_broker(repeat('a',64),repeat('b',64),12,repeat('e',64),repeat('9',64),repeat('8',64),repeat('5',64)) THEN RAISE EXCEPTION 'replay consumed'; END IF;
END $$;
RESET ROLE;
-- Wrong request and capture terminal digest must deny while the rest is valid.
UPDATE engine_v2_mike_github_route.storage_scope SET write_request_digest=repeat('0',64);
\connect postgres mike_provider_writer_fixture
DO $$ BEGIN
 IF engine_v2_mike_github_route.storage_allowed('alpha-v2-mike-evidence','review-fresh/'||repeat('f',64)||'/before/5881856e33b53e849c36d0ba1b9c598ed49f4388/11111111-1111-1111-1111-111111111111/390.png','write') THEN RAISE EXCEPTION 'wrong request admitted'; END IF;
END $$;
\connect postgres postgres
UPDATE engine_v2_mike_github_route.storage_scope SET write_request_digest=repeat('5',64),capture_terminal_digest=repeat('0',64);
\connect postgres mike_provider_writer_fixture
DO $$ BEGIN
 IF engine_v2_mike_github_route.storage_allowed('alpha-v2-mike-evidence','review-fresh/'||repeat('f',64)||'/before/5881856e33b53e849c36d0ba1b9c598ed49f4388/11111111-1111-1111-1111-111111111111/390.png','write') THEN RAISE EXCEPTION 'wrong closure admitted'; END IF;
END $$;
\connect postgres postgres
UPDATE engine_v2_mike_github_route.storage_scope SET capture_terminal_digest=repeat('d',64);
\connect postgres mike_provider_writer_fixture
DO $$ DECLARE k text:='review-fresh/'||repeat('f',64)||'/before/5881856e33b53e849c36d0ba1b9c598ed49f4388/11111111-1111-1111-1111-111111111111/390.png'; BEGIN
 INSERT INTO storage.objects VALUES('alpha-v2-mike-evidence',k);
 IF EXISTS(SELECT 1 FROM storage.objects WHERE name=k) THEN RAISE EXCEPTION 'writer read admitted'; END IF;
 BEGIN INSERT INTO storage.objects VALUES('alpha-v2-mike-evidence',replace(k,'390.png','820.png')); RAISE EXCEPTION 'wrong path admitted'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 BEGIN INSERT INTO storage.objects VALUES('alpha-v2-mike-evidence',k); RAISE EXCEPTION 'duplicate admitted'; EXCEPTION WHEN unique_violation THEN NULL; END;
END $$;
\connect postgres mike_provider_reader_fixture
DO $$ BEGIN IF EXISTS(SELECT 1 FROM storage.objects WHERE name LIKE 'review-fresh/%') THEN RAISE EXCEPTION 'read before own lease admitted'; END IF; END $$;
\connect postgres postgres
SET ROLE mike_route_observe;
DO $$ BEGIN IF NOT engine_v2_mike_github_route.settle(repeat('a',64),repeat('b',64),12,repeat('e',64),repeat('a',64)) THEN RAISE EXCEPTION 'write terminal failed'; END IF; END $$;
RESET ROLE;
SET ROLE mike_route_claim;
DO $$ BEGIN IF NOT engine_v2_mike_github_route.claim_broker(repeat('a',64),repeat('b',64),13,repeat('f',64),repeat('0',64),repeat('8',64),repeat('1',64)) THEN RAISE EXCEPTION 'read claim failed'; END IF; END $$;
RESET ROLE;
SET ROLE mike_route_observe;
DO $$ BEGIN IF NOT engine_v2_mike_github_route.observe_broker(repeat('a',64),repeat('b',64),13,repeat('f',64),repeat('0',64),repeat('8',64),repeat('1',64)) THEN RAISE EXCEPTION 'read observation failed'; END IF; END $$;
RESET ROLE;
SET ROLE mike_route_mediator;
DO $$ BEGIN IF NOT engine_v2_mike_github_route.consume_broker(repeat('a',64),repeat('b',64),13,repeat('f',64),repeat('1',64),repeat('8',64),repeat('6',64)) THEN RAISE EXCEPTION 'read consume failed'; END IF; END $$;
RESET ROLE;
\connect postgres mike_provider_reader_fixture
DO $$ BEGIN
 IF (SELECT count(*) FROM storage.objects WHERE name LIKE 'review-fresh/%')<>1 THEN RAISE EXCEPTION 'reader denied'; END IF;
 UPDATE storage.objects SET name='changed' WHERE name LIKE 'review-fresh/%'; IF FOUND THEN RAISE EXCEPTION 'update admitted'; END IF;
 DELETE FROM storage.objects WHERE name LIKE 'review-fresh/%'; IF FOUND THEN RAISE EXCEPTION 'delete admitted'; END IF;
END $$;
\connect postgres postgres
UPDATE engine_v2_mike_github_route.reservation SET revoked=true;
\connect postgres mike_provider_reader_fixture
DO $$ BEGIN IF EXISTS(SELECT 1 FROM storage.objects WHERE name LIKE 'review-fresh/%') THEN RAISE EXCEPTION 'revoked read admitted'; END IF; END $$;
\connect postgres postgres
SELECT 'PASS: dormant route storage, exact consumed write/read, independent capture and write terminal, replay/path/request/closure/revocation guards, immutable fresh object and historical access';
SQL
