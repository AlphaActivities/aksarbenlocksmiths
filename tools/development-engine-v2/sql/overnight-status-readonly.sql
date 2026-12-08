-- Read only aggregate for future private owner Command Center.
-- Does not approve batches, trigger Workflows or expose raw task receipts.
create or replace function engine_v2.overnight_status_summary(p_batch text)
returns table(
 batch_id text,revision bigint,enabled boolean,total_tasks integer,
 queued_tasks integer,running_tasks integer,verified_tasks integer,
 retryable_tasks integer,blocked_tasks integer,updated_at timestamptz
)
language sql stable security definer set search_path=pg_catalog
as $status$
 select c.batch_id,c.revision,c.enabled,
  count(t.task_position)::integer as total_tasks,
  count(t.task_position) filter (where t.status='queued')::integer as queued_tasks,
  count(t.task_position) filter (where t.status='running')::integer as running_tasks,
  count(t.task_position) filter (where t.status='verified')::integer as verified_tasks,
  count(t.task_position) filter (where t.status='retryable')::integer as retryable_tasks,
  count(t.task_position) filter (where t.status='blocked')::integer as blocked_tasks,
  c.updated_at
 from engine_v2.overnight_checkpoints c
 join engine_v2.dynamic_batches d on d.batch_id=c.batch_id
 join engine_v2.approval_registry a
  on a.batch_id=c.batch_id and a.approval_commit=c.approval_commit
 left join engine_v2.overnight_tasks t on t.batch_id=c.batch_id
 where p_batch ~ '^[0-9]{3,6}$' and p_batch<>'002'
  and c.batch_id=p_batch
  and c.manifest_digest=c.checkpoint->>'manifestDigest'
 group by c.batch_id,c.revision,c.enabled,c.updated_at
$status$;
revoke all on function engine_v2.overnight_status_summary(text)
 from public,anon,authenticated,service_role,alpha_v2_standing_provisioner;
grant execute on function engine_v2.overnight_status_summary(text)
 to alpha_v2_runner;
