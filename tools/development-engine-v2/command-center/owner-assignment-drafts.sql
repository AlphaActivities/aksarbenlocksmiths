-- Owner-only mobile assignment inbox. Drafts are never added to runner queues or signed for release.
-- Alpha Dev only. No real client change, no production release.
create table if not exists engine_v2.command_center_assignment_drafts (
 id uuid primary key default gen_random_uuid(),
 owner_id uuid not null references auth.users(id) on delete cascade,
 request_id uuid not null,
 client text not null check (client in ('mike','missy','juan','darcy')),
 title text not null check (length(btrim(title)) between 3 and 120),
 instructions text not null check (length(btrim(instructions)) between 10 and 4000),
 status text not null default 'draft' check (status='draft'),
 created_at timestamptz not null default now(),
 unique (owner_id,request_id)
);
alter table engine_v2.command_center_assignment_drafts enable row level security;
revoke all on table engine_v2.command_center_assignment_drafts from public,anon,authenticated;
-- No direct table grants. Two narrow RPCs authorize through the existing owner allowlist.
create or replace function public.alpha_v2_command_center_create_draft(
 p_request_id uuid,p_client text,p_title text,p_instructions text
) returns jsonb
language plpgsql security definer set search_path = ''
as $function$
declare current_owner uuid := auth.uid();
declare saved_id uuid;
begin
 if current_owner is null or not exists (
   select 1 from engine_v2.command_center_owners o where o.user_id = current_owner
 ) then return null; end if;
 if p_request_id is null or p_client not in ('mike','missy','juan','darcy')
    or p_client is null or p_title is null or length(btrim(p_title)) not between 3 and 120
    or p_instructions is null or length(btrim(p_instructions)) not between 10 and 4000 then
   raise exception 'Invalid assignment draft' using errcode='22023';
 end if;
 -- Bound new draft storage. Repeated request IDs are idempotent.
 select id into saved_id from engine_v2.command_center_assignment_drafts
 where owner_id=current_owner and request_id=p_request_id;
 if saved_id is null then
   if (select count(*) from engine_v2.command_center_assignment_drafts where owner_id=current_owner)>=100 then
      raise exception 'Assignment draft limit reached' using errcode='22023';
   end if;
   insert into engine_v2.command_center_assignment_drafts(owner_id,request_id,client,title,instructions)
   values (current_owner,p_request_id,p_client,btrim(p_title),btrim(p_instructions))
   on conflict (owner_id,request_id) do nothing returning id into saved_id;
   if saved_id is null then
     select id into saved_id from engine_v2.command_center_assignment_drafts
     where owner_id=current_owner and request_id=p_request_id;
   end if;
 end if;
 return jsonb_build_object('id',saved_id,'status','draft','released',false);
end
$function$;
revoke all on function public.alpha_v2_command_center_create_draft(uuid,text,text,text) from public,anon;
grant execute on function public.alpha_v2_command_center_create_draft(uuid,text,text,text) to authenticated;
create or replace function public.alpha_v2_command_center_list_drafts()
returns jsonb language sql security definer set search_path=''
as $function$
 select case when auth.uid() is null or not exists (
   select 1 from engine_v2.command_center_owners o where o.user_id=auth.uid()
 ) then null
 else jsonb_build_object('version',1,'drafts',coalesce((
   select jsonb_agg(jsonb_build_object(
      'id',d.id,'client',d.client,'title',d.title,'instructions',d.instructions,
      'status',d.status,'createdAt',to_char(d.created_at at time zone 'UTC','YYYY-MM-DD"T"HH24:MI:SS"Z"')
   ) order by d.created_at desc)
   from (select id,client,title,instructions,status,created_at
         from engine_v2.command_center_assignment_drafts
         where owner_id=auth.uid() order by created_at desc limit 50) d
 ),'[]'::jsonb)) end
$function$;
revoke all on function public.alpha_v2_command_center_list_drafts() from public,anon;
grant execute on function public.alpha_v2_command_center_list_drafts() to authenticated;
