\set ON_ERROR_STOP on
-- Running as disposable database admin, switch into each exact non-login group for tests.
CREATE FUNCTION public.capacity_assert(ok boolean, label text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN IF ok IS DISTINCT FROM true THEN RAISE EXCEPTION 'FAILED: %',label; END IF; RAISE NOTICE 'PASS: %',label; END $$;
SELECT public.capacity_assert(NOT EXISTS(SELECT 1 FROM pg_roles WHERE rolname LIKE 'mike_capacity_%_review' AND (rolcanlogin OR rolsuper OR rolbypassrls OR rolcreaterole OR rolcreatedb)), 'roles are restricted');
SELECT public.capacity_assert(NOT EXISTS(SELECT 1 FROM pg_auth_members m JOIN pg_roles r ON r.oid=m.roleid WHERE r.rolname LIKE 'mike_capacity_%_review'), 'no login memberships');
SELECT public.capacity_assert((SELECT count(*) FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='engine_v2_mike_capacity' AND c.relkind='r' AND c.relrowsecurity AND c.relforcerowsecurity)=3,'all tables force RLS');
SELECT public.capacity_assert(NOT EXISTS(SELECT 1 FROM pg_roles r CROSS JOIN pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE r.rolname IN ('mike_capacity_telemetry_review','mike_capacity_accounting_review','mike_capacity_reservation_review') AND n.nspname='engine_v2_mike_capacity' AND c.relkind='r' AND has_table_privilege(r.oid,c.oid,'SELECT,INSERT,UPDATE,DELETE,TRUNCATE')), 'no direct table privileges');
SELECT public.capacity_assert(NOT EXISTS(SELECT 1 FROM pg_roles r CROSS JOIN pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE r.rolname IN ('mike_capacity_telemetry_review','mike_capacity_accounting_review','mike_capacity_reservation_review') AND n.nspname='engine_v2_mike_capacity' AND has_function_privilege(r.oid,p.oid,'EXECUTE') AND NOT ((r.rolname='mike_capacity_telemetry_review' AND p.proname='publish_batch') OR (r.rolname='mike_capacity_reservation_review' AND p.proname IN ('reserve','resume','lookup')) OR (r.rolname='mike_capacity_accounting_review' AND p.proname IN ('record_terminal','settle')))), 'no cross-role routine or helper grants');
SET ROLE mike_capacity_reservation_review;
SELECT public.capacity_assert(NOT engine_v2_mike_capacity.reserve('mike-'||repeat('b',64),'{"databaseBytes":1,"storageBytes":1,"requests":1,"workflowSteps":1,"browserMs":1}'),'no batch fails closed');
DO $$ BEGIN
  BEGIN PERFORM 1 FROM engine_v2_mike_capacity.batch; RAISE EXCEPTION 'direct table read allowed'; EXCEPTION WHEN insufficient_privilege THEN RAISE NOTICE 'PASS: direct table read denied'; END;
  BEGIN PERFORM engine_v2_mike_capacity.publish_batch(NULL,NULL,NULL,NULL,NULL,NULL); RAISE EXCEPTION 'telemetry RPC allowed'; EXCEPTION WHEN insufficient_privilege THEN RAISE NOTICE 'PASS: telemetry RPC denied'; END;
END $$;
RESET ROLE;
SET ROLE mike_capacity_telemetry_review;
DO $$
DECLARE t timestamptz:=clock_timestamp(); d timestamptz:=date_trunc('day',t,'UTC'); u jsonb:='{"databaseBytes":0,"storageBytes":0,"requests":0,"workflowSteps":0,"browserMs":0}'; pin text:=repeat('a',64);
BEGIN
  PERFORM public.capacity_assert(NOT engine_v2_mike_capacity.publish_batch(repeat('b',64),repeat('f',64),t,t+interval '30 seconds',d,u),'wrong source pin');
  PERFORM public.capacity_assert(NOT engine_v2_mike_capacity.publish_batch(repeat('b',64),pin,t,t+interval '30 seconds',d,u-'requests'),'partial batch denied');
  PERFORM public.capacity_assert(NOT engine_v2_mike_capacity.publish_batch(repeat('b',64),pin,t,t+interval '30 seconds',d,u||'{"extra":1}'),'extra resource denied');
  PERFORM public.capacity_assert(NOT engine_v2_mike_capacity.publish_batch(repeat('b',64),pin,t,t+interval '30 seconds',d,u||'{"requests":-1}'),'negative usage denied');
  PERFORM public.capacity_assert(NOT engine_v2_mike_capacity.publish_batch(repeat('b',64),pin,t,t+interval '30 seconds',d,u||'{"requests":1.5}'),'fractional usage denied');
  PERFORM public.capacity_assert(NOT engine_v2_mike_capacity.publish_batch(repeat('b',64),pin,t,t+interval '30 seconds',d,u||'{"requests":80001}'),'overlimit usage denied');
  PERFORM public.capacity_assert(NOT engine_v2_mike_capacity.publish_batch(repeat('b',64),pin,t-interval '61 seconds',t+interval '1 second',d,u),'stale usage denied');
  PERFORM public.capacity_assert(NOT engine_v2_mike_capacity.publish_batch(repeat('b',64),pin,t,t+interval '30 seconds',d-interval '24 hours',u),'wrong window denied');
  PERFORM public.capacity_assert(engine_v2_mike_capacity.publish_batch(repeat('b',64),pin,t,t+interval '30 seconds',d,u),'complete batch accepted');
  PERFORM public.capacity_assert(NOT engine_v2_mike_capacity.publish_batch(repeat('b',64),pin,clock_timestamp(),clock_timestamp()+interval '30 seconds',d,u),'batch replay denied');
  PERFORM public.capacity_assert(NOT engine_v2_mike_capacity.publish_batch(repeat('c',64),pin,t-interval '1 second',t+interval '30 seconds',d,u),'older batch denied');
  BEGIN PERFORM engine_v2_mike_capacity.reserve(NULL,NULL); RAISE EXCEPTION 'reservation RPC allowed'; EXCEPTION WHEN insufficient_privilege THEN RAISE NOTICE 'PASS: reservation RPC denied'; END;
END $$;
RESET ROLE;
SELECT public.capacity_assert((SELECT count(*) FROM engine_v2_mike_capacity.batch)=1,'rejected batches produced no rows');
SET ROLE mike_capacity_reservation_review;
DO $$
DECLARE rid text:='mike-'||repeat('b',64); e jsonb:='{"databaseBytes":300000000,"storageBytes":1,"requests":1,"workflowSteps":1,"browserMs":1}';
BEGIN
  PERFORM public.capacity_assert(engine_v2_mike_capacity.lookup(rid)->>'state'='absent','lookup absent');
  PERFORM public.capacity_assert(engine_v2_mike_capacity.reserve(rid,e),'atomic reserve');
  PERFORM public.capacity_assert(engine_v2_mike_capacity.lookup(rid)->>'state'='held','lookup held');
  PERFORM public.capacity_assert(NOT engine_v2_mike_capacity.reserve(rid,e),'reservation replay denied');
  PERFORM public.capacity_assert(NOT engine_v2_mike_capacity.reserve('mike-'||repeat('c',64),e),'open hold counted');
  PERFORM public.capacity_assert(engine_v2_mike_capacity.resume(rid,e),'resume exact hold');
  PERFORM public.capacity_assert(NOT engine_v2_mike_capacity.resume(rid,e||'{"requests":2}'),'resume estimate mismatch denied');
  BEGIN PERFORM engine_v2_mike_capacity.settle(rid,repeat('d',64)); RAISE EXCEPTION 'settle RPC allowed'; EXCEPTION WHEN insufficient_privilege THEN RAISE NOTICE 'PASS: settlement RPC denied'; END;
END $$;
RESET ROLE;
SET ROLE mike_capacity_accounting_review;
DO $$
DECLARE rid text:='mike-'||repeat('b',64); d text:=repeat('d',64); t timestamptz:=clock_timestamp();
BEGIN
  PERFORM public.capacity_assert(NOT engine_v2_mike_capacity.settle(rid,d),'no terminal evidence denies settle');
  PERFORM public.capacity_assert(NOT engine_v2_mike_capacity.record_terminal(rid,d,t-interval '1 hour',t),'terminal before creation denied');
  PERFORM public.capacity_assert(NOT engine_v2_mike_capacity.record_terminal(rid,d,t,t+interval '5 seconds'),'future coverage denied');
  PERFORM public.capacity_assert(engine_v2_mike_capacity.record_terminal(rid,d,t,t),'terminal record accepted');
  PERFORM public.capacity_assert(engine_v2_mike_capacity.record_terminal(rid,d,t,t),'terminal exact idempotency');
  PERFORM public.capacity_assert(NOT engine_v2_mike_capacity.record_terminal(rid,repeat('e',64),t,t),'terminal conflict denied');
  PERFORM public.capacity_assert(NOT engine_v2_mike_capacity.settle(rid,d),'coverage predates terminal');
END $$;
RESET ROLE;
SET ROLE mike_capacity_reservation_review;
SELECT public.capacity_assert(NOT engine_v2_mike_capacity.resume('mike-'||repeat('b',64),'{"databaseBytes":300000000,"storageBytes":1,"requests":1,"workflowSteps":1,"browserMs":1}'),'terminal cannot resume');
RESET ROLE;
SET ROLE mike_capacity_telemetry_review;
SELECT public.capacity_assert(engine_v2_mike_capacity.publish_batch(repeat('c',64),repeat('a',64),clock_timestamp(),clock_timestamp()+interval '30 seconds',date_trunc('day',clock_timestamp(),'UTC'),'{"databaseBytes":0,"storageBytes":0,"requests":0,"workflowSteps":0,"browserMs":0}'),'post-terminal coverage accepted');
RESET ROLE;
SET ROLE mike_capacity_accounting_review;
SELECT public.capacity_assert(NOT engine_v2_mike_capacity.settle('mike-'||repeat('b',64),repeat('e',64)),'wrong terminal digest denied');
SELECT public.capacity_assert(engine_v2_mike_capacity.settle('mike-'||repeat('b',64),repeat('d',64)),'settlement succeeds');
SELECT public.capacity_assert(engine_v2_mike_capacity.settle('mike-'||repeat('b',64),repeat('d',64)),'settlement idempotent');
RESET ROLE;
SET ROLE mike_capacity_reservation_review;
SELECT public.capacity_assert(engine_v2_mike_capacity.lookup('mike-'||repeat('b',64))->>'state'='settled','lookup settled');
SELECT public.capacity_assert(NOT engine_v2_mike_capacity.reserve('mike-'||repeat('b',64),'{"databaseBytes":1,"storageBytes":1,"requests":1,"workflowSteps":1,"browserMs":1}'),'settled request cannot replay');
RESET ROLE;
SET ROLE mike_capacity_telemetry_review;
SELECT public.capacity_assert(engine_v2_mike_capacity.publish_batch(repeat('d',64),repeat('a',64),clock_timestamp(),clock_timestamp()+interval '500 milliseconds',date_trunc('day',clock_timestamp(),'UTC'),'{"databaseBytes":0,"storageBytes":0,"requests":0,"workflowSteps":0,"browserMs":0}'),'short-lived batch');
SELECT pg_sleep(0.6);
RESET ROLE;
SET ROLE mike_capacity_reservation_review;
SELECT public.capacity_assert(NOT engine_v2_mike_capacity.reserve('mike-'||repeat('f',64),'{"databaseBytes":1,"storageBytes":1,"requests":1,"workflowSteps":1,"browserMs":1}'),'expired batch denies reserve');
RESET ROLE;
SET ROLE mike_capacity_telemetry_review;
SELECT public.capacity_assert(engine_v2_mike_capacity.publish_batch(repeat('e',64),repeat('a',64),clock_timestamp(),clock_timestamp()+interval '30 seconds',date_trunc('day',clock_timestamp(),'UTC'),'{"databaseBytes":0,"storageBytes":0,"requests":0,"workflowSteps":0,"browserMs":0}'),'fresh batch restored for concurrency test');
RESET ROLE;
