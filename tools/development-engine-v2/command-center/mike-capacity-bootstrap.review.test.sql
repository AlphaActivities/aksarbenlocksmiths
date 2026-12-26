\set ON_ERROR_STOP on
-- Disposable PG 17 only, run as fixture superuser after the non-superuser bootstrap.
CREATE FUNCTION public.bootstrap_assert(ok boolean, label text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN IF ok IS DISTINCT FROM true THEN RAISE EXCEPTION 'FAILED: %',label; END IF; RAISE NOTICE 'PASS: %',label; END $$;
SELECT public.bootstrap_assert((SELECT NOT enabled AND NOT retired AND pin IS NULL AND batch_id IS NULL FROM engine_v2_mike_capacity.state),'dormant unpinned state');
SELECT public.bootstrap_assert((SELECT count(*) FROM engine_v2_mike_capacity.batch)=0 AND (SELECT count(*) FROM engine_v2_mike_capacity.reservation)=0,'no invented measurements or holds');
SELECT public.bootstrap_assert((SELECT count(*) FROM pg_roles WHERE rolname IN ('mike_capacity_owner_review','mike_capacity_telemetry_review','mike_capacity_reservation_review','mike_capacity_accounting_review') AND NOT rolcanlogin AND NOT rolbypassrls AND NOT rolsuper AND NOT rolcreaterole AND NOT rolcreatedb)=4,'four restricted roles');
SELECT public.bootstrap_assert(NOT EXISTS(SELECT 1 FROM pg_auth_members m JOIN pg_roles r ON r.oid=m.roleid WHERE r.rolname LIKE 'mike_capacity_%_review' AND (m.set_option OR m.inherit_option OR m.member<>(SELECT oid FROM pg_roles WHERE rolname='fixture_migrator'))),'no runtime SET or inherited access');
SELECT public.bootstrap_assert((SELECT count(*) FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='engine_v2_mike_capacity' AND c.relkind='r' AND c.relrowsecurity AND c.relforcerowsecurity)=3,'three forced RLS tables');
SET ROLE mike_capacity_telemetry_review;
SELECT public.bootstrap_assert(NOT engine_v2_mike_capacity.publish_batch(repeat('b',64),repeat('a',64),clock_timestamp(),clock_timestamp()+interval '30 seconds',date_trunc('day',clock_timestamp(),'UTC'),'{"databaseBytes":0,"storageBytes":0,"requests":0,"workflowSteps":0,"browserMs":0}'),'dormant publish fails even with well formed input');
RESET ROLE;
SET ROLE mike_capacity_reservation_review;
SELECT public.bootstrap_assert(NOT engine_v2_mike_capacity.reserve('mike-'||repeat('b',64),'{"databaseBytes":1,"storageBytes":1,"requests":1,"workflowSteps":1,"browserMs":1}'),'dormant reserve denied');
SELECT public.bootstrap_assert(NOT engine_v2_mike_capacity.resume('mike-'||repeat('b',64),'{"databaseBytes":1,"storageBytes":1,"requests":1,"workflowSteps":1,"browserMs":1}'),'dormant resume denied');
DO $$ BEGIN
  BEGIN PERFORM engine_v2_mike_capacity.retire(); RAISE EXCEPTION 'retire allowed'; EXCEPTION WHEN insufficient_privilege THEN RAISE NOTICE 'PASS: operator retire denied'; END;
  BEGIN UPDATE engine_v2_mike_capacity.state SET enabled=true; RAISE EXCEPTION 'state write allowed'; EXCEPTION WHEN insufficient_privilege THEN RAISE NOTICE 'PASS: direct state write denied'; END;
END $$;
RESET ROLE;
-- Simulate a future authorization in the isolated fixture only. No activation routine in candidate.
UPDATE engine_v2_mike_capacity.state SET pin=repeat('a',64), enabled=true;
SET ROLE mike_capacity_telemetry_review;
SELECT public.bootstrap_assert(engine_v2_mike_capacity.publish_batch(repeat('b',64),repeat('a',64),clock_timestamp(),clock_timestamp()+interval '30 seconds',date_trunc('day',clock_timestamp(),'UTC'),'{"databaseBytes":0,"storageBytes":0,"requests":0,"workflowSteps":0,"browserMs":0}'),'fixture activation control sample');
RESET ROLE;
SET ROLE mike_capacity_reservation_review;
SELECT public.bootstrap_assert(engine_v2_mike_capacity.reserve('mike-'||repeat('b',64),'{"databaseBytes":1,"storageBytes":1,"requests":1,"workflowSteps":1,"browserMs":1}'),'fixture held reservation');
SELECT public.bootstrap_assert(engine_v2_mike_capacity.resume('mike-'||repeat('b',64),'{"databaseBytes":1,"storageBytes":1,"requests":1,"workflowSteps":1,"browserMs":1}'),'fixture resume control');
RESET ROLE;
SET ROLE mike_capacity_owner_review;
SELECT engine_v2_mike_capacity.retire();
SELECT engine_v2_mike_capacity.retire();
RESET ROLE;
SELECT public.bootstrap_assert((SELECT retired AND NOT enabled AND pin IS NOT NULL AND batch_id IS NOT NULL FROM engine_v2_mike_capacity.state),'retirement retains source pin and batch pointer');
SET ROLE mike_capacity_telemetry_review;
SELECT public.bootstrap_assert(NOT engine_v2_mike_capacity.publish_batch(repeat('c',64),repeat('a',64),clock_timestamp(),clock_timestamp()+interval '30 seconds',date_trunc('day',clock_timestamp(),'UTC'),'{"databaseBytes":0,"storageBytes":0,"requests":0,"workflowSteps":0,"browserMs":0}'),'retired publish denied');
RESET ROLE;
SET ROLE mike_capacity_reservation_review;
SELECT public.bootstrap_assert(NOT engine_v2_mike_capacity.reserve('mike-'||repeat('c',64),'{"databaseBytes":1,"storageBytes":1,"requests":1,"workflowSteps":1,"browserMs":1}'),'retired reserve denied');
SELECT public.bootstrap_assert(NOT engine_v2_mike_capacity.resume('mike-'||repeat('b',64),'{"databaseBytes":1,"storageBytes":1,"requests":1,"workflowSteps":1,"browserMs":1}'),'retired resume denied with valid batch');
SELECT public.bootstrap_assert(engine_v2_mike_capacity.lookup('mike-'||repeat('b',64))->>'state'='held','held evidence remains visible');
RESET ROLE;
SET ROLE mike_capacity_accounting_review;
SELECT public.bootstrap_assert(engine_v2_mike_capacity.record_terminal('mike-'||repeat('b',64),repeat('d',64),clock_timestamp(),clock_timestamp()),'terminal receipt can be retained after retirement');
SELECT public.bootstrap_assert(NOT engine_v2_mike_capacity.settle('mike-'||repeat('b',64),repeat('d',64)),'fresh coverage required even after retirement');
RESET ROLE;
SELECT public.bootstrap_assert((SELECT count(*) FROM engine_v2_mike_capacity.batch)=1 AND (SELECT count(*) FROM engine_v2_mike_capacity.reservation WHERE terminal_digest IS NOT NULL AND settled_at IS NULL)=1,'audit records and outstanding hold preserved');
DO $$ BEGIN
  BEGIN UPDATE engine_v2_mike_capacity.state SET enabled=true; RAISE EXCEPTION 'retired enabled'; EXCEPTION WHEN check_violation THEN RAISE NOTICE 'PASS: retired state constraint'; END;
END $$;
