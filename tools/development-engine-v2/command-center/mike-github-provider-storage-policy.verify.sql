\set ON_ERROR_STOP on
-- Run after candidate policy installed against disabled empty fixture.
INSERT INTO engine_v2_mike_github_capture.slot_plan VALUES(1,3,'before','5881856e33b53e849c36d0ba1b9c598ed49f4388','11111111-1111-1111-1111-111111111111',390,repeat('f',64),repeat('a',64),repeat('b',64),repeat('c',64),repeat('e',64),'123','456',clock_timestamp()+interval '5 minutes',false);
INSERT INTO engine_v2_mike_github_capture.claim VALUES(1,repeat('a',64),repeat('b',64),repeat('c',64),repeat('e',64),repeat('f',64),'123','456');
INSERT INTO engine_v2_mike_github_capture.storage_scope VALUES(1,'review-fresh/'||repeat('f',64)||'/before/5881856e33b53e849c36d0ba1b9c598ed49f4388/11111111-1111-1111-1111-111111111111/390.png','11111111-1111-1111-1111-111111111111','22222222-2222-2222-2222-222222222222',4,repeat('d',64),clock_timestamp()+interval '5 minutes',false);
INSERT INTO engine_v2_mike_pilot.debit VALUES(3,repeat('c',64),'mike-pilot-'||repeat('a',64)||'-3',NULL);
\connect postgres mike_provider_writer_fixture
DO $$ DECLARE k text:='review-fresh/'||repeat('f',64)||'/before/5881856e33b53e849c36d0ba1b9c598ed49f4388/11111111-1111-1111-1111-111111111111/390.png'; BEGIN
 IF (SELECT count(*) FROM storage.objects WHERE name='historical-fixture.png')<>1 THEN RAISE EXCEPTION 'historical access changed'; END IF;
 BEGIN INSERT INTO storage.objects VALUES('alpha-v2-mike-evidence',k); RAISE EXCEPTION 'disabled pilot allowed'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
END $$;
\connect postgres postgres
UPDATE engine_v2_mike_pilot.pilot SET enabled=true;
\connect postgres mike_provider_writer_fixture
DO $$ DECLARE k text:='review-fresh/'||repeat('f',64)||'/before/5881856e33b53e849c36d0ba1b9c598ed49f4388/11111111-1111-1111-1111-111111111111/390.png'; BEGIN
 INSERT INTO storage.objects VALUES('alpha-v2-mike-evidence',k);
 IF EXISTS(SELECT 1 FROM storage.objects WHERE name=k) THEN RAISE EXCEPTION 'writer read admitted'; END IF;
 BEGIN INSERT INTO storage.objects VALUES('alpha-v2-mike-evidence',replace(k,'390.png','820.png')); RAISE EXCEPTION 'unclaimed slot admitted'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 BEGIN INSERT INTO storage.objects VALUES('alpha-v2-mike-evidence',k); RAISE EXCEPTION 'duplicate admitted'; EXCEPTION WHEN unique_violation THEN NULL; END;
END $$;
\connect postgres mike_provider_reader_fixture
DO $$ BEGIN IF EXISTS(SELECT 1 FROM storage.objects WHERE bucket_id='alpha-v2-mike-evidence' AND name LIKE 'review-fresh/%') THEN RAISE EXCEPTION 'read without separate debit admitted'; END IF; END $$;
\connect postgres postgres
INSERT INTO engine_v2_mike_pilot.debit VALUES(4,repeat('d',64),'mike-pilot-'||repeat('a',64)||'-4',NULL);
\connect postgres mike_provider_reader_fixture
DO $$ BEGIN
 IF (SELECT count(*) FROM storage.objects WHERE name LIKE 'review-fresh/%')<>1 THEN RAISE EXCEPTION 'reader failed'; END IF;
 UPDATE storage.objects SET name='changed' WHERE name LIKE 'review-fresh/%'; IF FOUND THEN RAISE EXCEPTION 'update admitted'; END IF;
 DELETE FROM storage.objects WHERE name LIKE 'review-fresh/%'; IF FOUND THEN RAISE EXCEPTION 'delete admitted'; END IF;
END $$;
\connect postgres postgres
UPDATE engine_v2_mike_github_capture.storage_scope SET revoked=true;
\connect postgres mike_provider_reader_fixture
DO $$ BEGIN IF EXISTS(SELECT 1 FROM storage.objects WHERE name LIKE 'review-fresh/%') THEN RAISE EXCEPTION 'revoked reader admitted'; END IF; END $$;
\connect postgres postgres
SELECT 'PASS: proposed provider policy, distinct write/read ledger slots, disabled pilot, separate logins, restrictive guard against broad policy, historical access preserved, duplicate/overwrite/delete/revocation denied';
