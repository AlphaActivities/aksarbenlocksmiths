-- Proposed isolated registry; apply only after independent review.
create table engine_v2.approval_registry (
 batch_id text primary key references engine_v2.dynamic_batches(batch_id),
 approval_commit text not null check (approval_commit ~ '^[a-f0-9]{40}$')
);
alter table engine_v2.approval_registry enable row level security;
revoke all on engine_v2.approval_registry from public,anon,authenticated,service_role,alpha_v2_runner;
grant select on engine_v2.approval_registry to alpha_v2_runner;
create policy runner_read_registered_approvals on engine_v2.approval_registry for select to alpha_v2_runner using (true);
