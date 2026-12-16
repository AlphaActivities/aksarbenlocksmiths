-- Disposable PostgreSQL only.
BEGIN;
INSERT INTO engine_v2.mike_capacity_snapshot(resource,used,observed_at)
SELECT k,0,clock_timestamp() FROM unnest(ARRAY['databaseBytes','storageBytes','requests','workflowSteps','browserMs']) k;
DO $test$
DECLARE id text:='mike-'||repeat('a',64); e jsonb:='{"databaseBytes":1,"storageBytes":1,"requests":1,"workflowSteps":1,"browserMs":1}'; terminal timestamptz;
BEGIN
 IF NOT engine_v2.reserve_mike_capacity(id,e) THEN RAISE EXCEPTION 'initial reservation failed'; END IF;
 terminal:=clock_timestamp();
 IF engine_v2.settle_mike_capacity(id) THEN RAISE EXCEPTION 'missing proof accepted'; END IF;
 INSERT INTO engine_v2.mike_capacity_terminal_accounting VALUES(id,repeat('d',64),terminal,terminal+interval '1 day');
 IF engine_v2.settle_mike_capacity(id) THEN RAISE EXCEPTION 'future coverage accepted'; END IF;
 UPDATE engine_v2.mike_capacity_terminal_accounting SET covered_through=terminal WHERE request_id=id;
 UPDATE engine_v2.mike_capacity_snapshot SET observed_at=terminal-interval '1 second';
 IF engine_v2.settle_mike_capacity(id) THEN RAISE EXCEPTION 'uncovered snapshot accepted'; END IF;
 UPDATE engine_v2.mike_capacity_snapshot SET observed_at=clock_timestamp();
 IF NOT engine_v2.settle_mike_capacity(id) THEN RAISE EXCEPTION 'settlement failed'; END IF;
 IF NOT engine_v2.settle_mike_capacity(id) THEN RAISE EXCEPTION 'idempotent settlement failed'; END IF;
 IF engine_v2.reserve_mike_capacity(id,e) THEN RAISE EXCEPTION 'replay admitted'; END IF;
 IF engine_v2.settle_mike_capacity('missing') THEN RAISE EXCEPTION 'unknown reservation accepted'; END IF;
 UPDATE engine_v2.mike_capacity_terminal_accounting SET terminal_digest=repeat('e',64) WHERE request_id=id;
 IF engine_v2.settle_mike_capacity(id) THEN RAISE EXCEPTION 'changed proof accepted'; END IF;
 UPDATE engine_v2.mike_capacity_snapshot SET used=799999999 WHERE resource='storageBytes';
 IF NOT engine_v2.reserve_mike_capacity('mike-'||repeat('b',64),e) THEN RAISE EXCEPTION 'settled capacity not released'; END IF;
 IF engine_v2.reserve_mike_capacity('mike-'||repeat('c',64),e) THEN RAISE EXCEPTION 'active reservation ignored'; END IF;
END $test$;
ROLLBACK;
