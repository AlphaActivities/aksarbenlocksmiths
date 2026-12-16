-- Run only against disposable PostgreSQL after ledger and settlement fixtures.
BEGIN;
INSERT INTO engine_v2.mike_capacity_snapshot(resource,used,observed_at)
SELECT k,0,clock_timestamp() FROM unnest(ARRAY['databaseBytes','storageBytes','requests','workflowSteps','browserMs']) k;
DO $$
DECLARE id text:='mike-'||repeat('a',64); e jsonb:='{"databaseBytes":1,"storageBytes":1,"requests":1,"workflowSteps":1,"browserMs":1}'; terminal timestamptz;
BEGIN
 IF NOT engine_v2.reserve_mike_capacity(id,e) THEN RAISE EXCEPTION 'initial reservation failed'; END IF;
 terminal:=clock_timestamp();
 IF engine_v2.settle_mike_capacity(id,terminal) THEN RAISE EXCEPTION 'premature settlement'; END IF;
 UPDATE engine_v2.mike_capacity_snapshot SET observed_at=clock_timestamp();
 IF NOT engine_v2.settle_mike_capacity(id,terminal) THEN RAISE EXCEPTION 'settlement failed'; END IF;
 IF NOT engine_v2.settle_mike_capacity(id,terminal) THEN RAISE EXCEPTION 'idempotent settlement failed'; END IF;
 IF engine_v2.reserve_mike_capacity(id,e) THEN RAISE EXCEPTION 'replay admitted'; END IF;
 IF engine_v2.settle_mike_capacity(id,terminal+interval '1 day') THEN RAISE EXCEPTION 'future terminal accepted'; END IF;
 IF engine_v2.settle_mike_capacity('missing',terminal) THEN RAISE EXCEPTION 'unknown reservation accepted'; END IF;
 UPDATE engine_v2.mike_capacity_snapshot SET used=799999999 WHERE resource='storageBytes';
 IF NOT engine_v2.reserve_mike_capacity('mike-'||repeat('b',64),e) THEN RAISE EXCEPTION 'settled capacity not released'; END IF;
 IF engine_v2.reserve_mike_capacity('mike-'||repeat('c',64),e) THEN RAISE EXCEPTION 'active reservation ignored'; END IF;
END $;
ROLLBACK;
