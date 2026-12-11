create table if not exists engine_v2.command_center_notifications (
 id uuid primary key default gen_random_uuid(),
 owner_id uuid not null references auth.users(id) on delete cascade,
 event_key text not null,
 title text not null check(length(title) between 1 and 100),
 message text not null check(length(message) between 1 and 300),
 created_at timestamptz not null default now(),
 read_at timestamptz,
 unique(owner_id,event_key)
);
alter table engine_v2.command_center_notifications enable row level security;
revoke all on engine_v2.command_center_notifications from anon,authenticated;
create or replace function public.alpha_v2_command_center_list_notifications()
returns jsonb language sql security definer set search_path=''
as $func$
select case when auth.uid() is null or not exists (
 select 1 from engine_v2.command_center_owners where user_id=auth.uid()
) then null else jsonb_build_object('version',1,'notifications',coalesce((
 select jsonb_agg(jsonb_build_object('id',n.id,'title',n.title,'message',n.message,
 'read',n.read_at is not null,'createdAt',n.created_at) order by n.created_at desc)
 from (select * from engine_v2.command_center_notifications where owner_id=auth.uid()
 order by created_at desc limit 100) n
),'[]'::jsonb)) end
$func$;
create or replace function public.alpha_v2_command_center_mark_notifications_read()
returns jsonb language plpgsql security definer set search_path=''
as $func$
begin
 if auth.uid() is null or not exists (
 select 1 from engine_v2.command_center_owners where user_id=auth.uid()
 ) then return null; end if;
 update engine_v2.command_center_notifications set read_at=now()
 where owner_id=auth.uid() and read_at is null;
 return jsonb_build_object('updated',true);
end
$func$;
revoke all on function public.alpha_v2_command_center_list_notifications() from public,anon;
revoke all on function public.alpha_v2_command_center_mark_notifications_read() from public,anon;
grant execute on function public.alpha_v2_command_center_list_notifications() to authenticated;
grant execute on function public.alpha_v2_command_center_mark_notifications_read() to authenticated;