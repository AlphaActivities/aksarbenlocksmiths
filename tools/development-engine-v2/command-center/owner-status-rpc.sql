-- Owner-bound, read-only snapshot function. Anonymous and unapproved authenticated users receive no results.
-- Requires the owner account to be created through Supabase Auth, NOT SQL.
create table if not exists engine_v2.command_center_owners (
 user_id uuid primary key references auth.users(id) on delete cascade,
 created_at timestamptz not null default now()
);
alter table engine_v2.command_center_owners enable row level security;
revoke all on engine_v2.command_center_owners from public, anon, authenticated;
create or replace function public.alpha_v2_command_center_status()
returns jsonb
language sql
security definer
set search_path = ''
as $$
 select case when auth.uid() is null or not exists (
  select 1 from engine_v2.command_center_owners o where o.user_id = auth.uid()
 ) then null
 else jsonb_build_object(
  'version', 1,
  'mode', 'live',
  'generatedAt', to_char(now() at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"'),
  'batches',coalesce((
    select jsonb_agg(jsonb_build_object(
      'id',p.batch_id,
      'client',p.client,
      'total',p.total,
      'verified',p.verified,
      'running',p.running,
      'queued',p.queued,
      'blocked',p.blocked,
      'status',case when p.blocked>0 then 'blocked' when p.running>0 then 'running' when p.verified=p.total and p.total>0 then 'verified' else 'queued' end,
      'updatedAt',to_char(now() at time zone 'UTC','YYYY-MM-DD"T"HH24:MI:SS"Z"')
    ) order by p.batch_id desc)
    from (select * from engine_v2.command_center_private_progress order by batch_id desc limit 1000) p
  ),'[]'::jsonb)
 ) end
$$;
revoke all on function public.alpha_v2_command_center_status() from public,anon;
grant execute on function public.alpha_v2_command_center_status() to authenticated;
-- Never write a user email/password or an account-specific UUID to migration files.
