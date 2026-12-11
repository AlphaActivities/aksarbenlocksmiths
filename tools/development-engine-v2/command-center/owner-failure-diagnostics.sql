-- Owner-only, sanitized engineering diagnostics. No raw evidence or private URLs leak.
create or replace function public.alpha_v2_command_center_failure_details()
returns jsonb language sql security definer set search_path=''
as $function$
select case when auth.uid() is null or not exists(
 select 1 from engine_v2.command_center_owners o where o.user_id=auth.uid()
) then null else jsonb_build_object('version',1,'failures',coalesce((
 select jsonb_agg(jsonb_build_object(
  'originalId', d.batch_id,
  'testId', (8000 + (d.batch_id::integer-900))::text,
  'reason',left(d.reason,240),
  'status','blocked'
 ) order by d.batch_id::integer)
 from (
  select t.batch_id,
   coalesce(nullif(t.evidence::jsonb->>'reason',''),
            nullif(t.evidence::jsonb->>'message',''),
            nullif(t.evidence::jsonb->>'note',''),
            'Acceptance gate failed, no detailed reason stored') as reason
  from engine_v2.dynamic_tasks t
  where t.status='blocked' and t.batch_id ~ '^9[0-9]{2}$'
  order by t.batch_id::integer limit 50
 ) d
),'[]'::jsonb)) end
$function$;
revoke all on function public.alpha_v2_command_center_failure_details() from public,anon;
grant execute on function public.alpha_v2_command_center_failure_details() to authenticated;
