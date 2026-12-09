CREATE OR REPLACE FUNCTION public.alpha_v2_command_center_batch_details()
 RETURNS jsonb
 LANGUAGE sql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
select case when (select auth.uid()) is null or not exists (select 1 from engine_v2.command_center_owners o where o.user_id=(select auth.uid()))
then null else jsonb_build_object('version',1,'batches',coalesce((
select jsonb_agg(z.batch order by z.sortkey) from (
 select '001'::text sortkey,
 jsonb_build_object(
  'id','001',
  'title',b.title,
  'startedAt',to_char(b.created_at at time zone 'UTC','YYYY-MM-DD"T"HH24:MI:SS"Z"'),
  'completedAt',(
    select to_char(max(e.created_at) at time zone 'UTC','YYYY-MM-DD"T"HH24:MI:SS"Z"')
    from engine_v2.events e where e.batch_id=b.id and e.kind='verified'
  ),
  'summary','Improved the private CRM notification experience, verified responsive behavior, and deployed the accepted changes to private staging.',
  'tasks',coalesce((
    select jsonb_agg(jsonb_build_object(
      'position',t.position,'title',left(t.description,240),'status',t.status,
      'occurredAt',(select to_char(max(e.created_at) at time zone 'UTC','YYYY-MM-DD"T"HH24:MI:SS"Z"')
        from engine_v2.events e where e.batch_id=b.id and e.position=t.position),
      'reason',case when t.status='blocked' then (
        select left(coalesce(nullif(e.evidence::jsonb->>'reason',''),nullif(e.evidence::jsonb->>'message',''),'Blocked, reason not recorded'),240)
        from engine_v2.events e where e.batch_id=b.id and e.position=t.position and e.kind='blocked'
        order by e.created_at desc limit 1
      ) else null end
    ) order by t.position)
    from engine_v2.tasks t where t.batch_id=b.id
  ),'[]'::jsonb)
 ) batch from engine_v2.batches b where b.title='Batch 001 CRM notification pilot'
 union all
 select '0800'::text sortkey,
 jsonb_build_object(
   'id','0800',
   'title','Engineering Assignment 8018',
   'startedAt',null,
   'completedAt',case when v.revision=2 and v.receipt->'verified'='true'::jsonb
       then to_char(v.updated_at at time zone 'UTC','YYYY-MM-DD"T"HH24:MI:SS"Z"') else null end,
   'summary','Increase the private callback queue accent stripe from 3px to 5px. Independent candidate acceptance, GitHub staging deployment and browser evidence required.',
   'tasks',jsonb_build_array(jsonb_build_object(
      'position',8018,
      'title','Increase Mike callback queue accent stripe from 3px to 5px in private staging',
      'status',case when v.revision=2 and v.receipt->'verified'='true'::jsonb then 'verified'
        when v.revision=1 then 'running' when v.revision=0 then 'queued' else 'blocked' end,
      'occurredAt',case when v.revision=2 and v.receipt->'verified'='true'::jsonb
        then to_char(v.updated_at at time zone 'UTC','YYYY-MM-DD"T"HH24:MI:SS"Z"') else null end,
      'reason',case when v.revision=1 then 'Verification pending' else null end,
      'evidence',case when v.revision=2 and v.receipt->'verified'='true'::jsonb then jsonb_build_object(
        'candidateSha',v.receipt->>'candidateSha',
        'browserRunId',v.receipt->'browserRunId',
        'stagingVersion',v.receipt->>'stagingVersion',
        'stagingCommit',v.receipt->>'stagingCommit',
        'stagingRunId',v.receipt->'stagingRunId',
        'visualEvidenceDigest',v.receipt->>'visualEvidenceDigest'
       ) else null end
    ))
 ) batch from engine_v2.overnight_0800_v4_execution v
 union all
 select d.batch_id,
 jsonb_build_object(
  'id',d.batch_id,
  'title','Engineering verification '||(8000+(d.batch_id::integer-900))::text,
  'startedAt',null,'completedAt',null,
  'summary',coalesce(nullif(left(d.manifest->'tasks'->0->>'objective',2000),''),'Engineering acceptance test'),
  'tasks',coalesce((
    select jsonb_agg(jsonb_build_object(
      'position',t.task_position,
      'title',coalesce(nullif(left(d.manifest->'tasks'->(t.task_position-1)->>'objective',2000),''),'Engineering task'),
      'status',t.status,'occurredAt',(
        select to_char(max(a.recorded_at) at time zone 'UTC','YYYY-MM-DD"T"HH24:MI:SS"Z"')
        from engine_v2.command_center_task_audit a
        where a.batch_id=t.batch_id and a.task_position=t.task_position and a.status=t.status
      ),
      'evidence',case when t.status='verified' then jsonb_strip_nulls(jsonb_build_object(
        'candidateSha',case when (t.evidence::jsonb->>'sha') ~ '^[a-f0-9]{40}
      'reason',case when t.status='blocked' then left(coalesce(nullif(t.evidence::jsonb->>'reason',''),nullif(t.evidence::jsonb->>'note',''),nullif(t.evidence::jsonb->>'message',''),'Acceptance blocked, no detailed reason recorded'),240) else null end
    ) order by t.task_position) from engine_v2.dynamic_tasks t where t.batch_id=d.batch_id
  ),'[]'::jsonb)
 ) batch from engine_v2.dynamic_batches d where d.batch_id ~ '^9[0-9]{2}$'
) z
),'[]'::jsonb)) end
$function$
 then t.evidence::jsonb->>'sha' end,
        'browserRunId',case when (t.evidence::jsonb->>'runId') ~ '^[0-9]{1,16}
      'reason',case when t.status='blocked' then left(coalesce(nullif(t.evidence::jsonb->>'reason',''),nullif(t.evidence::jsonb->>'note',''),nullif(t.evidence::jsonb->>'message',''),'Acceptance blocked, no detailed reason recorded'),240) else null end
    ) order by t.task_position) from engine_v2.dynamic_tasks t where t.batch_id=d.batch_id
  ),'[]'::jsonb)
 ) batch from engine_v2.dynamic_batches d where d.batch_id ~ '^9[0-9]{2}$'
) z
),'[]'::jsonb)) end
$function$
 then (t.evidence::jsonb->>'runId')::bigint end,
        'stagingCommit',case when (t.evidence::jsonb->'staging'->>'sha') ~ '^[a-f0-9]{40}
      'reason',case when t.status='blocked' then left(coalesce(nullif(t.evidence::jsonb->>'reason',''),nullif(t.evidence::jsonb->>'note',''),nullif(t.evidence::jsonb->>'message',''),'Acceptance blocked, no detailed reason recorded'),240) else null end
    ) order by t.task_position) from engine_v2.dynamic_tasks t where t.batch_id=d.batch_id
  ),'[]'::jsonb)
 ) batch from engine_v2.dynamic_batches d where d.batch_id ~ '^9[0-9]{2}$'
) z
),'[]'::jsonb)) end
$function$
 then t.evidence::jsonb->'staging'->>'sha' end,
        'stagingRunId',case when (t.evidence::jsonb->'staging'->>'runId') ~ '^[0-9]{1,16}
      'reason',case when t.status='blocked' then left(coalesce(nullif(t.evidence::jsonb->>'reason',''),nullif(t.evidence::jsonb->>'note',''),nullif(t.evidence::jsonb->>'message',''),'Acceptance blocked, no detailed reason recorded'),240) else null end
    ) order by t.task_position) from engine_v2.dynamic_tasks t where t.batch_id=d.batch_id
  ),'[]'::jsonb)
 ) batch from engine_v2.dynamic_batches d where d.batch_id ~ '^9[0-9]{2}$'
) z
),'[]'::jsonb)) end
$function$
 then (t.evidence::jsonb->'staging'->>'runId')::bigint end,
        'visualEvidenceDigest',case when (t.evidence::jsonb->>'digest') ~ '^[a-f0-9]{64}
      'reason',case when t.status='blocked' then left(coalesce(nullif(t.evidence::jsonb->>'reason',''),nullif(t.evidence::jsonb->>'note',''),nullif(t.evidence::jsonb->>'message',''),'Acceptance blocked, no detailed reason recorded'),240) else null end
    ) order by t.task_position) from engine_v2.dynamic_tasks t where t.batch_id=d.batch_id
  ),'[]'::jsonb)
 ) batch from engine_v2.dynamic_batches d where d.batch_id ~ '^9[0-9]{2}$'
) z
),'[]'::jsonb)) end
$function$
 then t.evidence::jsonb->>'digest' end,
        'stagingVersion',case when (t.evidence::jsonb->'staging'->>'version') ~ '^[0-9a-f-]{36}
      'reason',case when t.status='blocked' then left(coalesce(nullif(t.evidence::jsonb->>'reason',''),nullif(t.evidence::jsonb->>'note',''),nullif(t.evidence::jsonb->>'message',''),'Acceptance blocked, no detailed reason recorded'),240) else null end
    ) order by t.task_position) from engine_v2.dynamic_tasks t where t.batch_id=d.batch_id
  ),'[]'::jsonb)
 ) batch from engine_v2.dynamic_batches d where d.batch_id ~ '^9[0-9]{2}$'
) z
),'[]'::jsonb)) end
$function$
 then t.evidence::jsonb->'staging'->>'version' end
      )) else null end,
      'reason',case when t.status='blocked' then left(coalesce(nullif(t.evidence::jsonb->>'reason',''),nullif(t.evidence::jsonb->>'note',''),nullif(t.evidence::jsonb->>'message',''),'Acceptance blocked, no detailed reason recorded'),240) else null end
    ) order by t.task_position) from engine_v2.dynamic_tasks t where t.batch_id=d.batch_id
  ),'[]'::jsonb)
 ) batch from engine_v2.dynamic_batches d where d.batch_id ~ '^9[0-9]{2}$'
) z
),'[]'::jsonb)) end
$function$
