\set ON_ERROR_STOP on
-- Slot 1 exists from the independently verified claim/debit fixture.
INSERT INTO engine_v2_mike_github_claim_fixture.storage_scope VALUES
 (1,'review-fresh/'||repeat('f',64)||'/before/'||'5881856e33b53e849c36d0ba1b9c598ed49f4388'||'/11111111-1111-1111-1111-111111111111/390.png','11111111-1111-1111-1111-111111111111','22222222-2222-2222-2222-222222222222',clock_timestamp()+interval '5 minutes',false),
 (2,'review-fresh/'||repeat('f',64)||'/before/'||'5881856e33b53e849c36d0ba1b9c598ed49f4388'||'/11111111-1111-1111-1111-111111111111/820.png','11111111-1111-1111-1111-111111111111','22222222-2222-2222-2222-222222222222',clock_timestamp()+interval '5 minutes',false);
SET ROLE authenticated;
SET fixture.request_uid='11111111-1111-1111-1111-111111111111';
DO $$ DECLARE k text:='review-fresh/'||repeat('f',64)||'/before/'||'5881856e33b53e849c36d0ba1b9c598ed49f4388'||'/11111111-1111-1111-1111-111111111111/390.png';
BEGIN
 INSERT INTO storage.objects VALUES('private-fixture',k);
 IF (SELECT count(*) FROM storage.objects)<>0 THEN RAISE EXCEPTION 'writer read allowed'; END IF;
 BEGIN INSERT INTO storage.objects VALUES('private-fixture',k); RAISE EXCEPTION 'overwrite'; EXCEPTION WHEN unique_violation THEN NULL; END;
 BEGIN INSERT INTO storage.objects VALUES('private-fixture',replace(k,'390.png','820.png')); RAISE EXCEPTION 'unclaimed slot allowed'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 BEGIN INSERT INTO storage.objects VALUES('other-bucket',k); RAISE EXCEPTION 'wrong bucket allowed'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
END $$;
SET fixture.request_uid='22222222-2222-2222-2222-222222222222';
DO $$ BEGIN
 IF (SELECT count(*) FROM storage.objects)<>1 THEN RAISE EXCEPTION 'reader read denied'; END IF;
 UPDATE storage.objects SET name='changed'; IF FOUND THEN RAISE EXCEPTION 'update allowed'; END IF;
 DELETE FROM storage.objects; IF FOUND THEN RAISE EXCEPTION 'delete allowed'; END IF;
 BEGIN INSERT INTO storage.objects VALUES('private-fixture','unexpected'); RAISE EXCEPTION 'reader write allowed'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
END $$;
SET fixture.request_uid='33333333-3333-3333-3333-333333333333';
DO $$ BEGIN IF (SELECT count(*) FROM storage.objects)<>0 THEN RAISE EXCEPTION 'other identity read allowed'; END IF; END $$;
RESET ROLE;
UPDATE engine_v2_mike_github_claim_fixture.storage_scope SET revoked=true WHERE slot=1;
SET ROLE authenticated;
SET fixture.request_uid='22222222-2222-2222-2222-222222222222';
DO $$ BEGIN IF (SELECT count(*) FROM storage.objects)<>0 THEN RAISE EXCEPTION 'revoked reader allowed'; END IF; END $$;
RESET ROLE;
SELECT 'PASS: separate writer/reader, exact debited path, no overwrite/update/delete, revocation';
