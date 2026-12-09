-- Capacity-only migration. Keeps the existing activation lock and grants.
BEGIN;
SET LOCAL lock_timeout = '5s';
DO $activation$
BEGIN
 IF NOT EXISTS (SELECT 1 FROM pg_constraint
  WHERE conrelid='engine_v2.overnight_checkpoints'::regclass
    AND conname='overnight_checkpoints_enabled_check'
    AND pg_get_constraintdef(oid)='CHECK ((enabled = false))') THEN
  RAISE EXCEPTION 'Dormant activation lock is missing or changed';
 END IF;
END;
$activation$;
ALTER TABLE engine_v2.overnight_checkpoints
 DROP CONSTRAINT overnight_checkpoint_tasks,
 ADD CONSTRAINT overnight_checkpoint_tasks CHECK (COALESCE(
   jsonb_typeof(checkpoint->'tasks')='array'
   AND jsonb_array_length(checkpoint->'tasks') BETWEEN 1 AND 1000,false));
ALTER TABLE engine_v2.overnight_tasks
 DROP CONSTRAINT overnight_tasks_task_position_check,
 ADD CONSTRAINT overnight_tasks_task_position_check CHECK (task_position BETWEEN 1 AND 1000);
DO $capacity$
DECLARE
 port regprocedure;
 definition text;
 old_bound constant text := 'p_position not between 1 and 300';
 new_bound constant text := 'p_position not between 1 and 1000';
BEGIN
 FOREACH port IN ARRAY ARRAY[
  'engine_v2.overnight_claim_expected(text,text,bigint,integer,text,text)'::regprocedure,
  'engine_v2.overnight_reconcile_lease(text,integer)'::regprocedure
 ] LOOP
  definition := pg_get_functiondef(port);
  IF (length(definition)-length(replace(definition,old_bound,''))) <> length(old_bound) THEN
   RAISE EXCEPTION 'Unexpected live capacity guard for %',port;
  END IF;
  EXECUTE replace(definition,old_bound,new_bound);
 END LOOP;
END;
$capacity$;
COMMIT;
