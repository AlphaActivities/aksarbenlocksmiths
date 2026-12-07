-- Read-only owner status: include authentic Batch 001 pilot in client-delivery feed.
-- Preserve all canonical dynamic batch IDs and their signed receipts unchanged.
-- Owner verification and invocation restrictions are retained.
create or replace function public.alpha_v2_command_center_status()
returns jsonb language sql security definer set search_path=''
as $function$
 select case when auth.uid() is null or not exists (
   select 1 from engine_v2.command_center_owners o where o.user_id=auth.uid()
 ) then null else jsonb_build_object(
   'version',1,'mode','live',
   'generatedAt',to_char(now() at time zone 'UTC','YYYY-MM-DD"T"HH24:MI:SS"Z"'),
   'batches',coalesce((
     select jsonb_agg(jsonb_build_object(
       'id',p.batch_id,'client',p.client,'total',p.total,
       'verified',p.verified,'running',p.running,'queued',p.queued,
       'blocked',p.blocked,
       'status',case when p.blocked>0 then 'blocked'
          when p.running>0 then 'running'
          when p.verified=p.total and p.total>0 then 'verified'
          else 'queued' end,
       'updatedAt',to_char(now() at time zone 'UTC','YYYY-MM-DD"T"HH24:MI:SS"Z"')
     ) order by p.batch_id desc)
     from (
       select batch_id,client,total,verified,running,queued,blocked
       from engine_v2.command_center_private_progress
       union all
       select '001'::text,b.client,
         count(t.position)::integer as total,
         count(t.position) filter(where t.status='verified')::integer as verified,
         count(t.position) filter(where t.status='running')::integer as running,
         count(t.position) filter(where t.status='queued')::integer as queued,
         count(t.position) filter(where t.status='blocked')::integer as blocked
       from engine_v2.batches b
       left join engine_v2.tasks t on t.batch_id=b.id
       where b.title='Batch 001 CRM notification pilot'
         and not exists(select 1 from engine_v2.dynamic_batches where batch_id='001')
       group by b.id,b.client
     ) p
   ),'[]'::jsonb)
 ) end
$function$;
revoke all on function public.alpha_v2_command_center_status() from public,anon;
grant execute on function public.alpha_v2_command_center_status() to authenticated;
