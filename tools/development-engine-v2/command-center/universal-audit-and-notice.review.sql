
-- Private append-only engineering audit and owner inbox notices.
-- Does not create new assignments, approve scope, launch executor, send push, or touch production.
CREATE TABLE IF NOT EXISTS engine_v2.command_center_task_audit (
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 batch_id text NOT NULL,
 task_position integer NOT NULL,
 status text NOT NULL CHECK (status IN ('queued','running','verified','blocked')),
 recorded_at timestamptz NOT NULL DEFAULT pg_catalog.now(),
 evidence jsonb NOT NULL DEFAULT '{}'::jsonb
);
CREATE INDEX IF NOT EXISTS command_center_task_audit_lookup
 ON engine_v2.command_center_task_audit(batch_id,task_position,recorded_at DESC);
REVOKE ALL ON TABLE engine_v2.command_center_task_audit FROM PUBLIC,anon,authenticated;
REVOKE ALL ON SEQUENCE engine_v2.command_center_task_audit_id_seq FROM PUBLIC,anon,authenticated;

CREATE OR REPLACE FUNCTION engine_v2.command_center_dynamic_task_audit()
RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'pg_catalog'
AS $audit$
DECLARE
 previous_status text;
 event_id bigint;
 assignment_label text;
 notice_category text;
 notice_client text;
 safe_evidence jsonb;
BEGIN
 IF NEW.batch_id !~ '^[0-9]{3}$' OR NEW.status NOT IN ('queued','running','verified','blocked') THEN RETURN NEW; END IF;
 IF TG_OP='UPDATE' THEN
   previous_status:=OLD.status;
   IF NEW.status IS NOT DISTINCT FROM OLD.status AND NEW.evidence IS NOT DISTINCT FROM OLD.evidence THEN RETURN NEW; END IF;
 END IF;
 safe_evidence:='{}'::jsonb;
 IF NEW.evidence IS NOT NULL AND pg_catalog.left(pg_catalog.btrim(NEW.evidence),1)='{' THEN
   BEGIN
     safe_evidence:=NEW.evidence::jsonb;
   EXCEPTION WHEN others THEN
     safe_evidence:='{}'::jsonb;
   END;
 END IF;
 safe_evidence:=pg_catalog.jsonb_strip_nulls(pg_catalog.jsonb_build_object(
  'candidateSha',case when safe_evidence->>'sha' ~ '^[a-f0-9]{40}$' then safe_evidence->>'sha' end,
  'browserRunId',case when safe_evidence->>'runId' ~ '^[0-9]{1,16}$' then safe_evidence->'runId' end,
  'stagingCommit',case when safe_evidence->'staging'->>'sha' ~ '^[a-f0-9]{40}$' then safe_evidence->'staging'->>'sha' end,
  'stagingRunId',case when safe_evidence->'staging'->>'runId' ~ '^[0-9]{1,16}$' then safe_evidence->'staging'->'runId' end,
  'visualEvidenceDigest',case when safe_evidence->>'digest' ~ '^[a-f0-9]{64}$' then safe_evidence->>'digest' end,
  'stagingVersion',case when safe_evidence->'staging'->>'version' ~ '^[0-9a-f-]{36}$' then safe_evidence->'staging'->>'version' end
 ));
 INSERT INTO engine_v2.command_center_task_audit(batch_id,task_position,status,evidence)
 VALUES(NEW.batch_id,NEW.task_position,NEW.status,safe_evidence) RETURNING id INTO event_id;
 IF NEW.status IN ('running','blocked','verified') AND NEW.status IS DISTINCT FROM previous_status THEN
   assignment_label:=case when NEW.batch_id ~ '^9[0-9]{2}$' then (8000+(NEW.batch_id::integer-900))::text else NEW.batch_id end;
   notice_category:=case when previous_status='blocked' and NEW.status='verified' then 'recovered' else NEW.status end;
   SELECT case when manifest->>'client' IN ('mike','missy','juan','darcy') then manifest->>'client' else 'unassigned' end
     INTO notice_client FROM engine_v2.dynamic_batches WHERE batch_id=NEW.batch_id;
   INSERT INTO engine_v2.command_center_notifications(owner_id,event_key,title,message)
   SELECT owner.user_id,
    'alpha:assignment:'||NEW.batch_id||':'||NEW.task_position||':'||event_id||':'||notice_category,
    'Assignment '||assignment_label||' '||notice_category,
    'Client '||coalesce(notice_client,'unassigned')||'. Engineering status: '||notice_category||'. Open the report for evidence and next steps.'
   FROM engine_v2.command_center_owners owner
   ON CONFLICT(owner_id,event_key) DO NOTHING;
 END IF;
 RETURN NEW;
END
$audit$;
REVOKE ALL ON FUNCTION engine_v2.command_center_dynamic_task_audit() FROM PUBLIC,anon,authenticated;
DO $install$
BEGIN
 IF NOT EXISTS(SELECT 1 FROM pg_catalog.pg_trigger
  WHERE tgrelid='engine_v2.dynamic_tasks'::pg_catalog.regclass
   AND tgname='alpha_v2_dynamic_task_audit' AND NOT tgisinternal) THEN
  CREATE TRIGGER alpha_v2_dynamic_task_audit
   AFTER INSERT OR UPDATE OF status,evidence ON engine_v2.dynamic_tasks
   FOR EACH ROW EXECUTE FUNCTION engine_v2.command_center_dynamic_task_audit();
 END IF;
END
$install$;

-- Preserve existing Auth owner guard, existing event structure and existing 100-event bound.
CREATE OR REPLACE FUNCTION public.alpha_v2_command_center_list_notifications()
RETURNS jsonb LANGUAGE sql SECURITY DEFINER SET search_path TO ''
AS $notifications$
select case when (select auth.uid()) is null or not exists(
 select 1 from engine_v2.command_center_owners where user_id=(select auth.uid())
) then null else jsonb_build_object('version',1,'notifications',coalesce((
 select jsonb_agg(jsonb_build_object(
  'id',n.id,'title',n.title,'message',n.message,
  'read',n.read_at is not null,'createdAt',n.created_at,
  'category',case
    when n.event_key ~ ':recovered$' then 'recovered'
    when n.event_key ~ ':blocked$' then 'blocked'
    when n.event_key ~ ':running$' then 'running'
    when n.event_key ~ ':verified$' then 'verified'
    when n.title ~* 'approval required' then 'approval'
    when n.title ~* 'failed' then 'blocked'
    else 'update' end,
  'assignmentId',substring(n.title from 'Assignment ([0-9]{3,6})')
 ) order by n.created_at desc)
 from (select * from engine_v2.command_center_notifications where owner_id=(select auth.uid())
 order by created_at desc limit 100) n
),'[]'::jsonb)) end
$notifications$;
