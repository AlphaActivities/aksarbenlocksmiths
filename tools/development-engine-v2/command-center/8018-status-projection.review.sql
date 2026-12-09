CREATE OR REPLACE FUNCTION public.alpha_v2_command_center_status()
 RETURNS jsonb
 LANGUAGE sql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
select case when (select auth.uid()) is null or not exists (
 select 1 from engine_v2.command_center_owners o where o.user_id=(select auth.uid())
) then null else jsonb_build_object(
 'version',1,'mode','live',
 'generatedAt',to_char(now() at time zone 'UTC','YYYY-MM-DD"T"HH24:MI:SS"Z"'),
 'batches',coalesce((
   select jsonb_agg(jsonb_build_object(
     'id',p.batch_id,'client',p.client,
     'total',p.total,'verified',p.verified,'running',p.running,
     'queued',p.queued,'blocked',p.blocked,
     'status',case when p.blocked>0 then 'blocked'
       when p.running>0 then 'running'
       when p.verified=p.total and p.total>0 then 'verified'
       else 'queued' end,
     'updatedAt',p.recorded_at
   ) order by p.batch_id desc)
   from (
     select v.batch_id,v.client,v.total,v.verified,v.running,v.queued,v.blocked,
       null::text as recorded_at
     from engine_v2.command_center_private_progress v
     where v.batch_id <> '0800' or not exists(select 1 from engine_v2.overnight_0800_v4_execution)
     union all
     select '0800'::text,'mike'::text,1::integer,
       (revision=2 and receipt->'verified'='true'::jsonb)::integer,
       (revision=1)::integer,(revision=0)::integer,
       (revision=2 and receipt->'verified' is distinct from 'true'::jsonb)::integer,
       to_char(updated_at at time zone 'UTC','YYYY-MM-DD"T"HH24:MI:SS"Z"')
     from engine_v2.overnight_0800_v4_execution
     union all
     select '001'::text,b.client,
       count(t.position)::integer,
       count(t.position) filter(where t.status='verified')::integer,
       count(t.position) filter(where t.status='running')::integer,
       count(t.position) filter(where t.status='queued')::integer,
       count(t.position) filter(where t.status='blocked')::integer,
       to_char(coalesce((select max(e.created_at)
        from engine_v2.events e where e.batch_id=b.id),b.created_at)
        at time zone 'UTC','YYYY-MM-DD"T"HH24:MI:SS"Z"')
     from engine_v2.batches b
     left join engine_v2.tasks t on t.batch_id=b.id
     where b.title='Batch 001 CRM notification pilot'
       and not exists(select 1 from engine_v2.dynamic_batches where batch_id='001')
     group by b.id,b.client,b.created_at
   ) p
 ),'[]'::jsonb)
) end
$function$
