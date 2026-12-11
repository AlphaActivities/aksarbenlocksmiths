-- Applied on Alpha Dev Supabase 2026-12-07. Read-only and non-public.
-- No task instructions, customer records, secrets or raw evidence are exposed.
create or replace view engine_v2.command_center_private_progress
with (security_invoker = true) as
select b.batch_id,
       b.manifest->>'client' as client,
       jsonb_array_length(b.manifest->'tasks')::integer as total,
       count(t.task_position) filter (where t.status='verified')::integer as verified,
       count(t.task_position) filter (where t.status='running')::integer as running,
       count(t.task_position) filter (where t.status='queued')::integer as queued,
       count(t.task_position) filter (where t.status='blocked')::integer as blocked
from engine_v2.dynamic_batches b
left join engine_v2.dynamic_tasks t on t.batch_id=b.batch_id
where b.manifest->>'client' in ('mike','missy','juan','darcy')
and jsonb_typeof(b.manifest->'tasks')='array'
group by b.batch_id,b.manifest;
revoke all on engine_v2.command_center_private_progress from public,anon,authenticated;
-- No service-role or anonymous grant. Future viewer must be individually authorized.
