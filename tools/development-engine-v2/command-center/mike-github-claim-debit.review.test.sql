\set ON_ERROR_STOP on
-- Seed only disposable synthetic fixture values. No customer data.
SET ROLE mike_pilot_owner_review;
INSERT INTO engine_v2_mike_pilot_review.operation VALUES
 (1,'github_fixture_one',repeat('c',64),ARRAY[1000,700000,2,1,0,700000,1000]::bigint[]),
 (2,'github_fixture_two',repeat('d',64),ARRAY[1000,700000,2,1,0,700000,1000]::bigint[]);
INSERT INTO engine_v2_mike_github_claim_fixture.slot_plan VALUES
 (1,repeat('a',64),repeat('b',64),repeat('c',64),repeat('e',64),repeat('f',64),'123','456',clock_timestamp()+interval '10 minutes',false),
 (2,repeat('a',64),repeat('b',64),repeat('d',64),repeat('e',64),repeat('f',64),'123','457',clock_timestamp()+interval '10 minutes',false);
RESET ROLE;
DO $$ BEGIN
 IF has_table_privilege('mike_github_intake_fixture','engine_v2_mike_github_claim_fixture.claim','INSERT')
 OR has_table_privilege('mike_github_intake_fixture','engine_v2_mike_github_claim_fixture.slot_plan','UPDATE')
 OR has_schema_privilege('mike_github_intake_fixture','engine_v2_mike_pilot_review','USAGE')
 OR has_function_privilege('mike_github_intake_fixture','engine_v2_mike_pilot_review.debit_once(text,text,integer,text)','EXECUTE')
 OR has_function_privilege('mike_pilot_debit_review','engine_v2_mike_github_claim_fixture.claim_and_debit(integer,text,text,text,text,text,text,text,text)','EXECUTE')
 THEN RAISE EXCEPTION 'fixture ACL violation'; END IF;
END $$;
-- Actual separate login, not SET ROLE pretending to be authenticated.
\connect postgres mike_github_intake_fixture
DO $$ BEGIN
 IF engine_v2_mike_github_claim_fixture.claim_and_debit(1,repeat('a',64),repeat('b',64),repeat('c',64),repeat('e',64),repeat('f',64),'123','456',repeat('1',64))
 THEN RAISE EXCEPTION 'disabled ledger admission'; END IF;
END $$;
\connect postgres postgres
DO $$ BEGIN IF (SELECT count(*) FROM engine_v2_mike_github_claim_fixture.claim)<>0 THEN RAISE EXCEPTION 'orphan claim after rejected debit'; END IF; END $$;
UPDATE engine_v2_mike_pilot_review.pilot SET enabled=true,grant_digest=repeat('a',64),manifest_digest=repeat('b',64),
 scope_digest=repeat('1',64),risk_digest=repeat('2',64),enforcement_digest=repeat('3',64),expires_at=clock_timestamp()+interval '10 minutes',
 budget=ARRAY[2000,1400000,4,2,0,1400000,2000]::bigint[];
\connect postgres mike_github_intake_fixture
DO $$ BEGIN
 IF engine_v2_mike_github_claim_fixture.claim_and_debit(1,repeat('a',64),repeat('b',64),repeat('c',64),repeat('e',64),repeat('f',64),'999','456',repeat('1',64))
 OR engine_v2_mike_github_claim_fixture.claim_and_debit(1,repeat('a',64),repeat('b',64),repeat('c',64),repeat('e',64),repeat('f',64),'123','999',repeat('1',64))
 OR engine_v2_mike_github_claim_fixture.claim_and_debit(2,repeat('a',64),repeat('b',64),repeat('d',64),repeat('e',64),repeat('f',64),'123','457',repeat('1',64))
 THEN RAISE EXCEPTION 'wrong identity or out of order slot admitted'; END IF;
END $$;
BEGIN;
DO $$ BEGIN IF NOT engine_v2_mike_github_claim_fixture.claim_and_debit(1,repeat('a',64),repeat('b',64),repeat('c',64),repeat('e',64),repeat('f',64),'123','456',repeat('1',64))
 THEN RAISE EXCEPTION 'valid fixture rejected'; END IF; END $$;
ROLLBACK;
\connect postgres postgres
DO $$ BEGIN
 IF (SELECT count(*) FROM engine_v2_mike_github_claim_fixture.claim)<>0 OR (SELECT count(*) FROM engine_v2_mike_pilot_review.debit)<>0
 THEN RAISE EXCEPTION 'rollback left partial effect'; END IF;
END $$;
SELECT 'PASS: disabled, ACL isolation, wrong identity, order, atomic rollback; ready for concurrent claims';
