\set ON_ERROR_STOP on
-- Disposable PostgreSQL only. No live role memberships or objects.
CREATE ROLE fixture_public LOGIN;
DO $$ BEGIN
 IF (SELECT enabled FROM engine_v2_mike_pilot_review.pilot) OR
 (SELECT count(*) FROM engine_v2_mike_pilot_review.debit)<>0 THEN RAISE EXCEPTION 'not dormant'; END IF;
 IF has_schema_privilege('fixture_public','engine_v2_mike_pilot_review','USAGE')
 OR has_table_privilege('mike_pilot_debit_review','engine_v2_mike_pilot_review.debit','INSERT')
 OR has_table_privilege('mike_pilot_attest_review','engine_v2_mike_pilot_review.pilot','UPDATE')
 OR has_function_privilege('mike_pilot_debit_review','engine_v2_mike_pilot_review.attest_terminal(text,integer,text,text,text,timestamptz,text,text,bigint)','EXECUTE')
 OR has_function_privilege('mike_pilot_attest_review','engine_v2_mike_pilot_review.debit_once(text,text,integer,text)','EXECUTE')
 THEN RAISE EXCEPTION 'role separation violated'; END IF;
 IF (SELECT count(*) FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
 WHERE n.nspname='engine_v2_mike_pilot_review' AND c.relkind='r' AND c.relrowsecurity AND c.relforcerowsecurity)<>3
 THEN RAISE EXCEPTION 'RLS missing'; END IF;
END $$;
SET ROLE mike_pilot_debit_review;
DO $$ BEGIN IF engine_v2_mike_pilot_review.debit_once(repeat('a',64),repeat('b',64),1,repeat('c',64))
 THEN RAISE EXCEPTION 'disabled accepted'; END IF; END $$;
RESET ROLE;
SET ROLE mike_pilot_owner_review;
INSERT INTO engine_v2_mike_pilot_review.operation VALUES
 (1,'baseline_fixture',repeat('c',64),ARRAY[1,1,1,1,1000,1,1]::bigint[]),
 (2,'candidate_fixture',repeat('d',64),ARRAY[1,1,1,1,0,1,1]::bigint[]),
 (3,'terminal_fixture',repeat('e',64),ARRAY[1,1,1,1,0,1,1]::bigint[]),
 (4,'never_after_failure',repeat('f',64),ARRAY[1,1,1,1,0,1,1]::bigint[]);
-- This is deliberate test-only arming by schema owner; no activation RPC.
UPDATE engine_v2_mike_pilot_review.pilot SET enabled=true,grant_digest=repeat('a',64),manifest_digest=repeat('b',64),
 scope_digest=repeat('1',64),risk_digest=repeat('2',64),enforcement_digest=repeat('3',64),
 expires_at=clock_timestamp()+interval '1 hour',budget=ARRAY[10,10,10,10,2000,10,10]::bigint[];
RESET ROLE;
-- Each of the seven limits must deny an operation with no persistent debit.
DO $$ DECLARE i integer; b bigint[]; BEGIN
 FOR i IN 1..7 LOOP
  b:=ARRAY[10,10,10,10,2000,10,10]::bigint[]; b[i]:=0;
  UPDATE engine_v2_mike_pilot_review.pilot SET budget=b;
  SET LOCAL ROLE mike_pilot_debit_review;
  IF engine_v2_mike_pilot_review.debit_once(repeat('a',64),repeat('b',64),1,repeat('c',64))
   THEN RAISE EXCEPTION 'dimension % cap bypass',i; END IF;
  RESET ROLE;
 END LOOP;
 IF (SELECT count(*) FROM engine_v2_mike_pilot_review.debit)<>0 THEN RAISE EXCEPTION 'denial wrote debit'; END IF;
END $$;
UPDATE engine_v2_mike_pilot_review.pilot SET budget=ARRAY[10,10,10,10,2000,10,10]::bigint[];
SET ROLE mike_pilot_debit_review;
DO $$ BEGIN
 IF engine_v2_mike_pilot_review.debit_once(repeat('9',64),repeat('b',64),1,repeat('c',64))
 OR engine_v2_mike_pilot_review.debit_once(repeat('a',64),repeat('9',64),1,repeat('c',64))
 OR engine_v2_mike_pilot_review.debit_once(repeat('a',64),repeat('b',64),1,repeat('9',64))
 OR engine_v2_mike_pilot_review.debit_once(repeat('a',64),repeat('b',64),2,repeat('d',64))
 THEN RAISE EXCEPTION 'wrong identity or sequence accepted'; END IF;
 IF NOT engine_v2_mike_pilot_review.debit_once(repeat('a',64),repeat('b',64),1,repeat('c',64))
 THEN RAISE EXCEPTION 'first debit denied'; END IF;
 IF engine_v2_mike_pilot_review.debit_once(repeat('a',64),repeat('b',64),1,repeat('c',64))
 OR engine_v2_mike_pilot_review.debit_once(repeat('a',64),repeat('b',64),2,repeat('d',64))
 THEN RAISE EXCEPTION 'replay or premature continuation accepted'; END IF;
END $$;
RESET ROLE;
SET ROLE mike_pilot_attest_review;
DO $$ BEGIN
 IF engine_v2_mike_pilot_review.attest_terminal(repeat('a',64),1,repeat('c',64),'success',repeat('4',64),clock_timestamp(),NULL,NULL,NULL)
 OR engine_v2_mike_pilot_review.attest_terminal(repeat('a',64),1,repeat('c',64),'success',repeat('4',64),clock_timestamp(),repeat('5',64),repeat('6',64),1001)
 OR engine_v2_mike_pilot_review.attest_terminal(repeat('a',64),1,repeat('c',64),'success',repeat('4',64),clock_timestamp()+interval '1 hour',repeat('5',64),repeat('6',64),999)
 THEN RAISE EXCEPTION 'invalid browser closure accepted'; END IF;
 IF NOT engine_v2_mike_pilot_review.attest_terminal(repeat('a',64),1,repeat('c',64),'success',repeat('4',64),clock_timestamp(),repeat('5',64),repeat('6',64),999)
 THEN RAISE EXCEPTION 'valid fixture closure denied'; END IF;
 IF engine_v2_mike_pilot_review.attest_terminal(repeat('a',64),1,repeat('c',64),'success',repeat('4',64),clock_timestamp(),repeat('5',64),repeat('6',64),999)
 THEN RAISE EXCEPTION 'terminal replay accepted'; END IF;
END $$;
RESET ROLE;
UPDATE engine_v2_mike_pilot_review.pilot SET expires_at=clock_timestamp()-interval '1 second';
SET ROLE mike_pilot_debit_review;
DO $$ BEGIN IF engine_v2_mike_pilot_review.debit_once(repeat('a',64),repeat('b',64),2,repeat('d',64))
 THEN RAISE EXCEPTION 'expired decision accepted'; END IF; END $$;
RESET ROLE;
UPDATE engine_v2_mike_pilot_review.pilot SET expires_at=clock_timestamp()+interval '1 hour';
-- Slot 2 remains open for independent concurrent sessions in CI.
SELECT 'PASS: dormant, RLS, role isolation, all seven budget caps, identity, sequencing, replay, closure and expiry';
