-- Dormant isolated overnight checkpoint store, no client records copied.
create table if not exists engine_v2.overnight_checkpoints (
 batch_id text primary key check(batch_id ~ '^[0-9]{3,6}$' and batch_id<>'002'),
 manifest_digest text not null check(manifest_digest ~ '^[0-9a-f]{64}$'),
 approval_commit text not null check(approval_commit ~ '^[0-9a-f]{40}$'),
 checkpoint jsonb not null,
 revision bigint not null default 0 check(revision>=0),
 enabled boolean not null default false check(enabled=false),
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 constraint overnight_checkpoint_tasks check(coalesce(jsonb_typeof(checkpoint->'tasks')='array' and jsonb_array_length(checkpoint->'tasks') between 1 and 300,false)),
 constraint overnight_checkpoint_batch_match check(coalesce(checkpoint->>'batchId'=batch_id,false)),
 constraint overnight_checkpoint_digest_match check(coalesce(checkpoint->>'manifestDigest'=manifest_digest,false)),
 constraint overnight_checkpoint_noprod check(coalesce(checkpoint->>'productionAllowed'='false',false)),
 constraint overnight_checkpoint_zero_spend check(coalesce(checkpoint->>'maxSpendCents'='0',false))
);
alter table engine_v2.overnight_checkpoints enable row level security;
revoke all on engine_v2.overnight_checkpoints from public,anon,authenticated,service_role,alpha_v2_runner,alpha_v2_standing_provisioner;
-- No grant to the runner. Privileged migrations own the table; no records inserted.
create or replace function engine_v2.overnight_read_checkpoint(p_batch text)
returns table(batch_id text,checkpoint jsonb)
language sql stable security definer set search_path=pg_catalog
as $fn$
 select c.batch_id,c.checkpoint from engine_v2.overnight_checkpoints c
 join engine_v2.dynamic_batches b on b.batch_id=c.batch_id
 join engine_v2.approval_registry a on a.batch_id=c.batch_id
 where p_batch=c.batch_id and c.enabled=true and
 a.approval_commit=c.approval_commit and
 c.checkpoint->>'manifestDigest'=c.manifest_digest and
 c.checkpoint->>'productionAllowed'='false' and
 c.checkpoint->>'maxSpendCents'='0'
$fn$;
revoke all on function engine_v2.overnight_read_checkpoint(text) from public,anon,authenticated,service_role,alpha_v2_standing_provisioner;
grant execute on function engine_v2.overnight_read_checkpoint(text) to alpha_v2_runner;
