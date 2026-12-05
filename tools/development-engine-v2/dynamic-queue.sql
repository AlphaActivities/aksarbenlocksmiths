-- Proposed migration; do not apply until reviewed and tested in isolation.
create table engine_v2.dynamic_batches (
 batch_id text primary key check(batch_id ~ '^[0-9]{3,12}$'),
 manifest jsonb not null
);
create table engine_v2.dynamic_tasks (
 batch_id text references engine_v2.dynamic_batches(batch_id),
 task_position integer check(task_position between 1 and 300),
 dependencies integer[] not null,
 status text not null default 'queued' check(status in ('queued','running','verified','blocked')),
 lease uuid, evidence text,
 primary key(batch_id,task_position)
);
alter table engine_v2.dynamic_batches enable row level security;
alter table engine_v2.dynamic_tasks enable row level security;
revoke all on engine_v2.dynamic_batches,engine_v2.dynamic_tasks from public,anon,authenticated,alpha_v2_runner;
-- Submission requires an independently provisioned immutable manifest.
create function engine_v2.dynamic_submit(p_id text,p_manifest jsonb) returns boolean
language sql security definer set search_path=pg_catalog as $$
 select exists(select 1 from engine_v2.dynamic_batches b where b.batch_id=p_id and b.manifest=p_manifest)
$$;
create function engine_v2.dynamic_claim(p_id text,p_position integer)
returns table(batch_id text,task_position integer,lease uuid)
language sql security definer set search_path=pg_catalog as $$
 update engine_v2.dynamic_tasks t set status='running',lease=gen_random_uuid()
 where t.batch_id=p_id and t.task_position=p_position and t.status='queued'
 and not exists(select 1 from unnest(t.dependencies) d(pos) where not exists(
 select 1 from engine_v2.dynamic_tasks prior where prior.batch_id=p_id and prior.task_position=d.pos and prior.status='verified'))
 and not exists(select 1 from engine_v2.dynamic_tasks prior where prior.batch_id=p_id and prior.task_position<p_position and prior.status<>'verified')
 returning t.batch_id,t.task_position,t.lease
$$;
create function engine_v2.dynamic_finish(p_id text,p_position integer,p_lease uuid,p_status text,p_evidence text)
returns boolean language sql security definer set search_path=pg_catalog as $$
 with changed as (update engine_v2.dynamic_tasks t set status=p_status,evidence=p_evidence,lease=null
 where t.batch_id=p_id and t.task_position=p_position and t.status='running' and t.lease=p_lease
 and p_status in ('verified','blocked') and length(trim(p_evidence))>0 returning 1)
 select exists(select 1 from changed)
$$;
revoke all on function engine_v2.dynamic_submit(text,jsonb),engine_v2.dynamic_claim(text,integer),engine_v2.dynamic_finish(text,integer,uuid,text,text) from public,anon,authenticated;
grant execute on function engine_v2.dynamic_submit(text,jsonb),engine_v2.dynamic_claim(text,integer),engine_v2.dynamic_finish(text,integer,uuid,text,text) to alpha_v2_runner;

-- Read only verified receipts, never expose active leases.
create function engine_v2.dynamic_verified(p_id text,p_position integer)
returns table(batch_id text,task_position integer,evidence text)
language sql security definer set search_path=pg_catalog as $$
 select t.batch_id,t.task_position,t.evidence from engine_v2.dynamic_tasks t
 where t.batch_id=p_id and t.task_position=p_position and t.status='verified' and t.lease is null
$$;
revoke all on function engine_v2.dynamic_verified(text,integer) from public,anon,authenticated;
grant execute on function engine_v2.dynamic_verified(text,integer) to alpha_v2_runner;
