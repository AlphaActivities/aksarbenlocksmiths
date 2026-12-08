-- Dormant, separated durable assignment claim state machine.
-- No data or live credentials; existing signed engine_v2 tables are unchanged.
-- Privileged per-batch authorization is a separate prerequisite.
create table if not exists engine_v2.overnight_tasks (
 batch_id text not null references engine_v2.overnight_checkpoints(batch_id),
 task_position integer not null check(task_position between 1 and 300),
 assignment_id text not null check(assignment_id ~ '^[0-9]{4,12}$'),
 dependencies integer[] not null default '{}',
 status text not null default 'queued' check(status in ('queued','running','verified','retryable','blocked')),
 attempts integer not null default 0 check(attempts between 0 and 3),
 lease uuid,
 retry_after timestamptz,
 receipt jsonb,
 primary key (batch_id,task_position),
 unique (batch_id,assignment_id),
 constraint overnight_verified_evidence check(
  (status='verified' and receipt is not null and receipt->>'verified'='true'
    and coalesce(receipt->>'digest' ~ '^[a-f0-9]{64}$',false))
  or (status<>'verified' and receipt is null)
 ),
 constraint overnight_running_lease check(status<>'running' or lease is not null),
 constraint overnight_assignment_floor check(assignment_id::bigint>=8000)
);
create unique index if not exists overnight_single_running_task
 on engine_v2.overnight_tasks(batch_id) where status='running';
alter table engine_v2.overnight_tasks enable row level security;
revoke all on engine_v2.overnight_tasks
 from public,anon,authenticated,service_role,alpha_v2_runner,alpha_v2_standing_provisioner;

create or replace function engine_v2.overnight_claim_expected(
 p_batch text,p_digest text,p_revision bigint,p_position integer,
 p_assignment_id text,p_mode text
) returns table(
 state text,batch_id text,manifest_digest text,task_position integer,lease text
) language plpgsql security definer set search_path=pg_catalog as $fn$
declare c engine_v2.overnight_checkpoints%rowtype;
declare t engine_v2.overnight_tasks%rowtype;
declare new_lease uuid;
begin
 if p_batch is null or p_batch !~ '^[0-9]{3,6}
  raise exception 'Overnight claim outside fixed scope';
 end if;
 select * into c from engine_v2.overnight_checkpoints cp
  where cp.batch_id=p_batch for update;
 if not found or c.enabled is distinct from true or
   c.manifest_digest<>p_digest or
   c.checkpoint->>'productionAllowed'<>'false' or
   c.checkpoint->>'maxSpendCents'<>'0' or
   not exists (
    select 1 from engine_v2.dynamic_batches b
    join engine_v2.approval_registry a on a.batch_id=b.batch_id
    where b.batch_id=p_batch and a.approval_commit=c.approval_commit
   ) then
  raise exception 'Overnight grant or durable checkpoint is not enabled';
 end if;
 if c.revision<>p_revision then
  return query select 'already-claimed'::text,p_batch,p_digest,p_position,null::text;
  return;
 end if;
 select * into t from engine_v2.overnight_tasks q
  where q.batch_id=p_batch and q.task_position=p_position for update;
 if not found or t.assignment_id<>p_assignment_id or
   t.attempts>=3 or
   (p_mode='claim' and t.status<>'queued') or
   (p_mode='retry' and (t.status<>'retryable' or
      t.retry_after is null or t.retry_after>now())) or
   exists (select 1 from engine_v2.overnight_tasks prev
       where prev.batch_id=p_batch and prev.task_position<p_position
       and prev.status<>'verified') or
   exists (select 1 from engine_v2.overnight_tasks active
       where active.batch_id=p_batch and active.status='running') then
  raise exception 'Overnight position, dependency or attempt gate denied';
 end if;
 new_lease=gen_random_uuid();
 update engine_v2.overnight_tasks q
  set status='running',attempts=q.attempts+1,lease=new_lease,retry_after=null
  where q.batch_id=p_batch and q.task_position=p_position;
 update engine_v2.overnight_checkpoints cp
  set revision=cp.revision+1,updated_at=now(),
   checkpoint=jsonb_set(jsonb_set(
    cp.checkpoint,'{revision}',to_jsonb(cp.revision+1),true),
    array['tasks',(p_position-1)::text],
    jsonb_set(jsonb_set(jsonb_set(cp.checkpoint->'tasks'->(p_position-1),
      '{status}','"running"'::jsonb,true),
      '{attempts}',to_jsonb(t.attempts+1),true),
      '{lease}',to_jsonb(new_lease::text),true),
    false)
  where cp.batch_id=p_batch;
 return query select 'claimed'::text,p_batch,p_digest,p_position,new_lease::text;
end;
$fn$;

create or replace function engine_v2.overnight_reconcile_lease(
 p_batch text,p_position integer
) returns table(batch_id text,task_position integer,status text)
language plpgsql stable security definer set search_path=pg_catalog as $fn$
begin
 if p_batch is null or p_batch !~ '^[0-9]{3,6}
  raise exception 'Overnight reconciliation outside fixed scope';
 end if;
 return query select q.batch_id,q.task_position,
    case when q.status in ('running','verified','blocked') then q.status
         else 'lost'::text end
  from engine_v2.overnight_tasks q
  join engine_v2.overnight_checkpoints c on c.batch_id=q.batch_id
  join engine_v2.approval_registry a on a.batch_id=c.batch_id
  where q.batch_id=p_batch and q.task_position=p_position
    and c.enabled=true and a.approval_commit=c.approval_commit;
end;
$fn$;

revoke all on function engine_v2.overnight_claim_expected(text,text,bigint,integer,text,text)
 from public,anon,authenticated,service_role,alpha_v2_standing_provisioner;
revoke all on function engine_v2.overnight_reconcile_lease(text,integer)
 from public,anon,authenticated,service_role,alpha_v2_standing_provisioner;
grant execute on function engine_v2.overnight_claim_expected(text,text,bigint,integer,text,text)
 to alpha_v2_runner;
grant execute on function engine_v2.overnight_reconcile_lease(text,integer)
 to alpha_v2_runner;
 or p_batch='002'
   or p_digest is null or p_digest !~ '^[a-f0-9]{64}
  raise exception 'Overnight claim outside fixed scope';
 end if;
 select * into c from engine_v2.overnight_checkpoints cp
  where cp.batch_id=p_batch for update;
 if not found or c.enabled is distinct from true or
   c.manifest_digest<>p_digest or
   c.checkpoint->>'productionAllowed'<>'false' or
   c.checkpoint->>'maxSpendCents'<>'0' or
   not exists (
    select 1 from engine_v2.dynamic_batches b
    join engine_v2.approval_registry a on a.batch_id=b.batch_id
    where b.batch_id=p_batch and a.approval_commit=c.approval_commit
   ) then
  raise exception 'Overnight grant or durable checkpoint is not enabled';
 end if;
 if c.revision<>p_revision then
  return query select 'already-claimed'::text,p_batch,p_digest,p_position,null::text;
  return;
 end if;
 select * into t from engine_v2.overnight_tasks q
  where q.batch_id=p_batch and q.task_position=p_position for update;
 if not found or t.assignment_id<>p_assignment_id or
   t.attempts>=3 or
   (p_mode='claim' and t.status<>'queued') or
   (p_mode='retry' and (t.status<>'retryable' or
      t.retry_after is null or t.retry_after>now())) or
   exists (select 1 from engine_v2.overnight_tasks prev
       where prev.batch_id=p_batch and prev.task_position<p_position
       and prev.status<>'verified') or
   exists (select 1 from engine_v2.overnight_tasks active
       where active.batch_id=p_batch and active.status='running') then
  raise exception 'Overnight position, dependency or attempt gate denied';
 end if;
 new_lease=gen_random_uuid();
 update engine_v2.overnight_tasks q
  set status='running',attempts=q.attempts+1,lease=new_lease,retry_after=null
  where q.batch_id=p_batch and q.task_position=p_position;
 update engine_v2.overnight_checkpoints cp
  set revision=cp.revision+1,updated_at=now(),
   checkpoint=jsonb_set(jsonb_set(
    cp.checkpoint,'{revision}',to_jsonb(cp.revision+1),true),
    array['tasks',(p_position-1)::text],
    jsonb_set(jsonb_set(jsonb_set(cp.checkpoint->'tasks'->(p_position-1),
      '{status}','"running"'::jsonb,true),
      '{attempts}',to_jsonb(t.attempts+1),true),
      '{lease}',to_jsonb(new_lease::text),true),
    false)
  where cp.batch_id=p_batch;
 return query select 'claimed'::text,p_batch,p_digest,p_position,new_lease::text;
end;
$fn$;

create or replace function engine_v2.overnight_reconcile_lease(
 p_batch text,p_position integer
) returns table(batch_id text,task_position integer,status text)
language plpgsql stable security definer set search_path=pg_catalog as $fn$
begin
 if p_batch !~ '^[0-9]{3,6}$' or p_batch='002'
  or p_position not between 1 and 300 then
  raise exception 'Overnight reconciliation outside fixed scope';
 end if;
 return query select q.batch_id,q.task_position,
    case when q.status in ('running','verified','blocked') then q.status
         else 'lost'::text end
  from engine_v2.overnight_tasks q
  join engine_v2.overnight_checkpoints c on c.batch_id=q.batch_id
  join engine_v2.approval_registry a on a.batch_id=c.batch_id
  where q.batch_id=p_batch and q.task_position=p_position
    and c.enabled=true and a.approval_commit=c.approval_commit;
end;
$fn$;

revoke all on function engine_v2.overnight_claim_expected(text,text,bigint,integer,text,text)
 from public,anon,authenticated,service_role,alpha_v2_standing_provisioner;
revoke all on function engine_v2.overnight_reconcile_lease(text,integer)
 from public,anon,authenticated,service_role,alpha_v2_standing_provisioner;
grant execute on function engine_v2.overnight_claim_expected(text,text,bigint,integer,text,text)
 to alpha_v2_runner;
grant execute on function engine_v2.overnight_reconcile_lease(text,integer)
 to alpha_v2_runner;

   or p_assignment_id is null or p_assignment_id !~ '^[0-9]{4,12}
  raise exception 'Overnight claim outside fixed scope';
 end if;
 select * into c from engine_v2.overnight_checkpoints cp
  where cp.batch_id=p_batch for update;
 if not found or c.enabled is distinct from true or
   c.manifest_digest<>p_digest or
   c.checkpoint->>'productionAllowed'<>'false' or
   c.checkpoint->>'maxSpendCents'<>'0' or
   not exists (
    select 1 from engine_v2.dynamic_batches b
    join engine_v2.approval_registry a on a.batch_id=b.batch_id
    where b.batch_id=p_batch and a.approval_commit=c.approval_commit
   ) then
  raise exception 'Overnight grant or durable checkpoint is not enabled';
 end if;
 if c.revision<>p_revision then
  return query select 'already-claimed'::text,p_batch,p_digest,p_position,null::text;
  return;
 end if;
 select * into t from engine_v2.overnight_tasks q
  where q.batch_id=p_batch and q.task_position=p_position for update;
 if not found or t.assignment_id<>p_assignment_id or
   t.attempts>=3 or
   (p_mode='claim' and t.status<>'queued') or
   (p_mode='retry' and (t.status<>'retryable' or
      t.retry_after is null or t.retry_after>now())) or
   exists (select 1 from engine_v2.overnight_tasks prev
       where prev.batch_id=p_batch and prev.task_position<p_position
       and prev.status<>'verified') or
   exists (select 1 from engine_v2.overnight_tasks active
       where active.batch_id=p_batch and active.status='running') then
  raise exception 'Overnight position, dependency or attempt gate denied';
 end if;
 new_lease=gen_random_uuid();
 update engine_v2.overnight_tasks q
  set status='running',attempts=q.attempts+1,lease=new_lease,retry_after=null
  where q.batch_id=p_batch and q.task_position=p_position;
 update engine_v2.overnight_checkpoints cp
  set revision=cp.revision+1,updated_at=now(),
   checkpoint=jsonb_set(jsonb_set(
    cp.checkpoint,'{revision}',to_jsonb(cp.revision+1),true),
    array['tasks',(p_position-1)::text],
    jsonb_set(jsonb_set(jsonb_set(cp.checkpoint->'tasks'->(p_position-1),
      '{status}','"running"'::jsonb,true),
      '{attempts}',to_jsonb(t.attempts+1),true),
      '{lease}',to_jsonb(new_lease::text),true),
    false)
  where cp.batch_id=p_batch;
 return query select 'claimed'::text,p_batch,p_digest,p_position,new_lease::text;
end;
$fn$;

create or replace function engine_v2.overnight_reconcile_lease(
 p_batch text,p_position integer
) returns table(batch_id text,task_position integer,status text)
language plpgsql stable security definer set search_path=pg_catalog as $fn$
begin
 if p_batch !~ '^[0-9]{3,6}$' or p_batch='002'
  or p_position not between 1 and 300 then
  raise exception 'Overnight reconciliation outside fixed scope';
 end if;
 return query select q.batch_id,q.task_position,
    case when q.status in ('running','verified','blocked') then q.status
         else 'lost'::text end
  from engine_v2.overnight_tasks q
  join engine_v2.overnight_checkpoints c on c.batch_id=q.batch_id
  join engine_v2.approval_registry a on a.batch_id=c.batch_id
  where q.batch_id=p_batch and q.task_position=p_position
    and c.enabled=true and a.approval_commit=c.approval_commit;
end;
$fn$;

revoke all on function engine_v2.overnight_claim_expected(text,text,bigint,integer,text,text)
 from public,anon,authenticated,service_role,alpha_v2_standing_provisioner;
revoke all on function engine_v2.overnight_reconcile_lease(text,integer)
 from public,anon,authenticated,service_role,alpha_v2_standing_provisioner;
grant execute on function engine_v2.overnight_claim_expected(text,text,bigint,integer,text,text)
 to alpha_v2_runner;
grant execute on function engine_v2.overnight_reconcile_lease(text,integer)
 to alpha_v2_runner;

   or p_assignment_id::bigint < 8000
   or p_position is null or p_position not between 1 and 300
   or p_revision is null or p_revision < 0
   or p_mode is null or p_mode not in ('claim','retry') then
  raise exception 'Overnight claim outside fixed scope';
 end if;
 select * into c from engine_v2.overnight_checkpoints cp
  where cp.batch_id=p_batch for update;
 if not found or c.enabled is distinct from true or
   c.manifest_digest<>p_digest or
   c.checkpoint->>'productionAllowed'<>'false' or
   c.checkpoint->>'maxSpendCents'<>'0' or
   not exists (
    select 1 from engine_v2.dynamic_batches b
    join engine_v2.approval_registry a on a.batch_id=b.batch_id
    where b.batch_id=p_batch and a.approval_commit=c.approval_commit
   ) then
  raise exception 'Overnight grant or durable checkpoint is not enabled';
 end if;
 if c.revision<>p_revision then
  return query select 'already-claimed'::text,p_batch,p_digest,p_position,null::text;
  return;
 end if;
 select * into t from engine_v2.overnight_tasks q
  where q.batch_id=p_batch and q.task_position=p_position for update;
 if not found or t.assignment_id<>p_assignment_id or
   t.attempts>=3 or
   (p_mode='claim' and t.status<>'queued') or
   (p_mode='retry' and (t.status<>'retryable' or
      t.retry_after is null or t.retry_after>now())) or
   exists (select 1 from engine_v2.overnight_tasks prev
       where prev.batch_id=p_batch and prev.task_position<p_position
       and prev.status<>'verified') or
   exists (select 1 from engine_v2.overnight_tasks active
       where active.batch_id=p_batch and active.status='running') then
  raise exception 'Overnight position, dependency or attempt gate denied';
 end if;
 new_lease=gen_random_uuid();
 update engine_v2.overnight_tasks q
  set status='running',attempts=q.attempts+1,lease=new_lease,retry_after=null
  where q.batch_id=p_batch and q.task_position=p_position;
 update engine_v2.overnight_checkpoints cp
  set revision=cp.revision+1,updated_at=now(),
   checkpoint=jsonb_set(jsonb_set(
    cp.checkpoint,'{revision}',to_jsonb(cp.revision+1),true),
    array['tasks',(p_position-1)::text],
    jsonb_set(jsonb_set(jsonb_set(cp.checkpoint->'tasks'->(p_position-1),
      '{status}','"running"'::jsonb,true),
      '{attempts}',to_jsonb(t.attempts+1),true),
      '{lease}',to_jsonb(new_lease::text),true),
    false)
  where cp.batch_id=p_batch;
 return query select 'claimed'::text,p_batch,p_digest,p_position,new_lease::text;
end;
$fn$;

create or replace function engine_v2.overnight_reconcile_lease(
 p_batch text,p_position integer
) returns table(batch_id text,task_position integer,status text)
language plpgsql stable security definer set search_path=pg_catalog as $fn$
begin
 if p_batch !~ '^[0-9]{3,6}$' or p_batch='002'
  or p_position not between 1 and 300 then
  raise exception 'Overnight reconciliation outside fixed scope';
 end if;
 return query select q.batch_id,q.task_position,
    case when q.status in ('running','verified','blocked') then q.status
         else 'lost'::text end
  from engine_v2.overnight_tasks q
  join engine_v2.overnight_checkpoints c on c.batch_id=q.batch_id
  join engine_v2.approval_registry a on a.batch_id=c.batch_id
  where q.batch_id=p_batch and q.task_position=p_position
    and c.enabled=true and a.approval_commit=c.approval_commit;
end;
$fn$;

revoke all on function engine_v2.overnight_claim_expected(text,text,bigint,integer,text,text)
 from public,anon,authenticated,service_role,alpha_v2_standing_provisioner;
revoke all on function engine_v2.overnight_reconcile_lease(text,integer)
 from public,anon,authenticated,service_role,alpha_v2_standing_provisioner;
grant execute on function engine_v2.overnight_claim_expected(text,text,bigint,integer,text,text)
 to alpha_v2_runner;
grant execute on function engine_v2.overnight_reconcile_lease(text,integer)
 to alpha_v2_runner;
 or p_batch='002'
  or p_position is null or p_position not between 1 and 300 then
  raise exception 'Overnight reconciliation outside fixed scope';
 end if;
 return query select q.batch_id,q.task_position,
    case when q.status in ('running','verified','blocked') then q.status
         else 'lost'::text end
  from engine_v2.overnight_tasks q
  join engine_v2.overnight_checkpoints c on c.batch_id=q.batch_id
  join engine_v2.approval_registry a on a.batch_id=c.batch_id
  where q.batch_id=p_batch and q.task_position=p_position
    and c.enabled=true and a.approval_commit=c.approval_commit;
end;
$fn$;

revoke all on function engine_v2.overnight_claim_expected(text,text,bigint,integer,text,text)
 from public,anon,authenticated,service_role,alpha_v2_standing_provisioner;
revoke all on function engine_v2.overnight_reconcile_lease(text,integer)
 from public,anon,authenticated,service_role,alpha_v2_standing_provisioner;
grant execute on function engine_v2.overnight_claim_expected(text,text,bigint,integer,text,text)
 to alpha_v2_runner;
grant execute on function engine_v2.overnight_reconcile_lease(text,integer)
 to alpha_v2_runner;
 or p_batch='002'
   or p_digest is null or p_digest !~ '^[a-f0-9]{64}
  raise exception 'Overnight claim outside fixed scope';
 end if;
 select * into c from engine_v2.overnight_checkpoints cp
  where cp.batch_id=p_batch for update;
 if not found or c.enabled is distinct from true or
   c.manifest_digest<>p_digest or
   c.checkpoint->>'productionAllowed'<>'false' or
   c.checkpoint->>'maxSpendCents'<>'0' or
   not exists (
    select 1 from engine_v2.dynamic_batches b
    join engine_v2.approval_registry a on a.batch_id=b.batch_id
    where b.batch_id=p_batch and a.approval_commit=c.approval_commit
   ) then
  raise exception 'Overnight grant or durable checkpoint is not enabled';
 end if;
 if c.revision<>p_revision then
  return query select 'already-claimed'::text,p_batch,p_digest,p_position,null::text;
  return;
 end if;
 select * into t from engine_v2.overnight_tasks q
  where q.batch_id=p_batch and q.task_position=p_position for update;
 if not found or t.assignment_id<>p_assignment_id or
   t.attempts>=3 or
   (p_mode='claim' and t.status<>'queued') or
   (p_mode='retry' and (t.status<>'retryable' or
      t.retry_after is null or t.retry_after>now())) or
   exists (select 1 from engine_v2.overnight_tasks prev
       where prev.batch_id=p_batch and prev.task_position<p_position
       and prev.status<>'verified') or
   exists (select 1 from engine_v2.overnight_tasks active
       where active.batch_id=p_batch and active.status='running') then
  raise exception 'Overnight position, dependency or attempt gate denied';
 end if;
 new_lease=gen_random_uuid();
 update engine_v2.overnight_tasks q
  set status='running',attempts=q.attempts+1,lease=new_lease,retry_after=null
  where q.batch_id=p_batch and q.task_position=p_position;
 update engine_v2.overnight_checkpoints cp
  set revision=cp.revision+1,updated_at=now(),
   checkpoint=jsonb_set(jsonb_set(
    cp.checkpoint,'{revision}',to_jsonb(cp.revision+1),true),
    array['tasks',(p_position-1)::text],
    jsonb_set(jsonb_set(jsonb_set(cp.checkpoint->'tasks'->(p_position-1),
      '{status}','"running"'::jsonb,true),
      '{attempts}',to_jsonb(t.attempts+1),true),
      '{lease}',to_jsonb(new_lease::text),true),
    false)
  where cp.batch_id=p_batch;
 return query select 'claimed'::text,p_batch,p_digest,p_position,new_lease::text;
end;
$fn$;

create or replace function engine_v2.overnight_reconcile_lease(
 p_batch text,p_position integer
) returns table(batch_id text,task_position integer,status text)
language plpgsql stable security definer set search_path=pg_catalog as $fn$
begin
 if p_batch !~ '^[0-9]{3,6}$' or p_batch='002'
  or p_position not between 1 and 300 then
  raise exception 'Overnight reconciliation outside fixed scope';
 end if;
 return query select q.batch_id,q.task_position,
    case when q.status in ('running','verified','blocked') then q.status
         else 'lost'::text end
  from engine_v2.overnight_tasks q
  join engine_v2.overnight_checkpoints c on c.batch_id=q.batch_id
  join engine_v2.approval_registry a on a.batch_id=c.batch_id
  where q.batch_id=p_batch and q.task_position=p_position
    and c.enabled=true and a.approval_commit=c.approval_commit;
end;
$fn$;

revoke all on function engine_v2.overnight_claim_expected(text,text,bigint,integer,text,text)
 from public,anon,authenticated,service_role,alpha_v2_standing_provisioner;
revoke all on function engine_v2.overnight_reconcile_lease(text,integer)
 from public,anon,authenticated,service_role,alpha_v2_standing_provisioner;
grant execute on function engine_v2.overnight_claim_expected(text,text,bigint,integer,text,text)
 to alpha_v2_runner;
grant execute on function engine_v2.overnight_reconcile_lease(text,integer)
 to alpha_v2_runner;

   or p_assignment_id is null or p_assignment_id !~ '^[0-9]{4,12}
  raise exception 'Overnight claim outside fixed scope';
 end if;
 select * into c from engine_v2.overnight_checkpoints cp
  where cp.batch_id=p_batch for update;
 if not found or c.enabled is distinct from true or
   c.manifest_digest<>p_digest or
   c.checkpoint->>'productionAllowed'<>'false' or
   c.checkpoint->>'maxSpendCents'<>'0' or
   not exists (
    select 1 from engine_v2.dynamic_batches b
    join engine_v2.approval_registry a on a.batch_id=b.batch_id
    where b.batch_id=p_batch and a.approval_commit=c.approval_commit
   ) then
  raise exception 'Overnight grant or durable checkpoint is not enabled';
 end if;
 if c.revision<>p_revision then
  return query select 'already-claimed'::text,p_batch,p_digest,p_position,null::text;
  return;
 end if;
 select * into t from engine_v2.overnight_tasks q
  where q.batch_id=p_batch and q.task_position=p_position for update;
 if not found or t.assignment_id<>p_assignment_id or
   t.attempts>=3 or
   (p_mode='claim' and t.status<>'queued') or
   (p_mode='retry' and (t.status<>'retryable' or
      t.retry_after is null or t.retry_after>now())) or
   exists (select 1 from engine_v2.overnight_tasks prev
       where prev.batch_id=p_batch and prev.task_position<p_position
       and prev.status<>'verified') or
   exists (select 1 from engine_v2.overnight_tasks active
       where active.batch_id=p_batch and active.status='running') then
  raise exception 'Overnight position, dependency or attempt gate denied';
 end if;
 new_lease=gen_random_uuid();
 update engine_v2.overnight_tasks q
  set status='running',attempts=q.attempts+1,lease=new_lease,retry_after=null
  where q.batch_id=p_batch and q.task_position=p_position;
 update engine_v2.overnight_checkpoints cp
  set revision=cp.revision+1,updated_at=now(),
   checkpoint=jsonb_set(jsonb_set(
    cp.checkpoint,'{revision}',to_jsonb(cp.revision+1),true),
    array['tasks',(p_position-1)::text],
    jsonb_set(jsonb_set(jsonb_set(cp.checkpoint->'tasks'->(p_position-1),
      '{status}','"running"'::jsonb,true),
      '{attempts}',to_jsonb(t.attempts+1),true),
      '{lease}',to_jsonb(new_lease::text),true),
    false)
  where cp.batch_id=p_batch;
 return query select 'claimed'::text,p_batch,p_digest,p_position,new_lease::text;
end;
$fn$;

create or replace function engine_v2.overnight_reconcile_lease(
 p_batch text,p_position integer
) returns table(batch_id text,task_position integer,status text)
language plpgsql stable security definer set search_path=pg_catalog as $fn$
begin
 if p_batch !~ '^[0-9]{3,6}$' or p_batch='002'
  or p_position not between 1 and 300 then
  raise exception 'Overnight reconciliation outside fixed scope';
 end if;
 return query select q.batch_id,q.task_position,
    case when q.status in ('running','verified','blocked') then q.status
         else 'lost'::text end
  from engine_v2.overnight_tasks q
  join engine_v2.overnight_checkpoints c on c.batch_id=q.batch_id
  join engine_v2.approval_registry a on a.batch_id=c.batch_id
  where q.batch_id=p_batch and q.task_position=p_position
    and c.enabled=true and a.approval_commit=c.approval_commit;
end;
$fn$;

revoke all on function engine_v2.overnight_claim_expected(text,text,bigint,integer,text,text)
 from public,anon,authenticated,service_role,alpha_v2_standing_provisioner;
revoke all on function engine_v2.overnight_reconcile_lease(text,integer)
 from public,anon,authenticated,service_role,alpha_v2_standing_provisioner;
grant execute on function engine_v2.overnight_claim_expected(text,text,bigint,integer,text,text)
 to alpha_v2_runner;
grant execute on function engine_v2.overnight_reconcile_lease(text,integer)
 to alpha_v2_runner;

   or p_assignment_id::bigint < 8000
   or p_position is null or p_position not between 1 and 300
   or p_revision is null or p_revision < 0
   or p_mode is null or p_mode not in ('claim','retry') then
  raise exception 'Overnight claim outside fixed scope';
 end if;
 select * into c from engine_v2.overnight_checkpoints cp
  where cp.batch_id=p_batch for update;
 if not found or c.enabled is distinct from true or
   c.manifest_digest<>p_digest or
   c.checkpoint->>'productionAllowed'<>'false' or
   c.checkpoint->>'maxSpendCents'<>'0' or
   not exists (
    select 1 from engine_v2.dynamic_batches b
    join engine_v2.approval_registry a on a.batch_id=b.batch_id
    where b.batch_id=p_batch and a.approval_commit=c.approval_commit
   ) then
  raise exception 'Overnight grant or durable checkpoint is not enabled';
 end if;
 if c.revision<>p_revision then
  return query select 'already-claimed'::text,p_batch,p_digest,p_position,null::text;
  return;
 end if;
 select * into t from engine_v2.overnight_tasks q
  where q.batch_id=p_batch and q.task_position=p_position for update;
 if not found or t.assignment_id<>p_assignment_id or
   t.attempts>=3 or
   (p_mode='claim' and t.status<>'queued') or
   (p_mode='retry' and (t.status<>'retryable' or
      t.retry_after is null or t.retry_after>now())) or
   exists (select 1 from engine_v2.overnight_tasks prev
       where prev.batch_id=p_batch and prev.task_position<p_position
       and prev.status<>'verified') or
   exists (select 1 from engine_v2.overnight_tasks active
       where active.batch_id=p_batch and active.status='running') then
  raise exception 'Overnight position, dependency or attempt gate denied';
 end if;
 new_lease=gen_random_uuid();
 update engine_v2.overnight_tasks q
  set status='running',attempts=q.attempts+1,lease=new_lease,retry_after=null
  where q.batch_id=p_batch and q.task_position=p_position;
 update engine_v2.overnight_checkpoints cp
  set revision=cp.revision+1,updated_at=now(),
   checkpoint=jsonb_set(jsonb_set(
    cp.checkpoint,'{revision}',to_jsonb(cp.revision+1),true),
    array['tasks',(p_position-1)::text],
    jsonb_set(jsonb_set(jsonb_set(cp.checkpoint->'tasks'->(p_position-1),
      '{status}','"running"'::jsonb,true),
      '{attempts}',to_jsonb(t.attempts+1),true),
      '{lease}',to_jsonb(new_lease::text),true),
    false)
  where cp.batch_id=p_batch;
 return query select 'claimed'::text,p_batch,p_digest,p_position,new_lease::text;
end;
$fn$;

create or replace function engine_v2.overnight_reconcile_lease(
 p_batch text,p_position integer
) returns table(batch_id text,task_position integer,status text)
language plpgsql stable security definer set search_path=pg_catalog as $fn$
begin
 if p_batch !~ '^[0-9]{3,6}$' or p_batch='002'
  or p_position not between 1 and 300 then
  raise exception 'Overnight reconciliation outside fixed scope';
 end if;
 return query select q.batch_id,q.task_position,
    case when q.status in ('running','verified','blocked') then q.status
         else 'lost'::text end
  from engine_v2.overnight_tasks q
  join engine_v2.overnight_checkpoints c on c.batch_id=q.batch_id
  join engine_v2.approval_registry a on a.batch_id=c.batch_id
  where q.batch_id=p_batch and q.task_position=p_position
    and c.enabled=true and a.approval_commit=c.approval_commit;
end;
$fn$;

revoke all on function engine_v2.overnight_claim_expected(text,text,bigint,integer,text,text)
 from public,anon,authenticated,service_role,alpha_v2_standing_provisioner;
revoke all on function engine_v2.overnight_reconcile_lease(text,integer)
 from public,anon,authenticated,service_role,alpha_v2_standing_provisioner;
grant execute on function engine_v2.overnight_claim_expected(text,text,bigint,integer,text,text)
 to alpha_v2_runner;
grant execute on function engine_v2.overnight_reconcile_lease(text,integer)
 to alpha_v2_runner;
