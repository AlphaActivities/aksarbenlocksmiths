-- Editing is restricted to still-inert owner drafts; it cannot submit or release work.
alter table engine_v2.command_center_assignment_drafts
  add column if not exists updated_at timestamptz not null default now();

create or replace function public.alpha_v2_command_center_update_draft(
 p_id uuid,p_client text,p_title text,p_instructions text
) returns jsonb language plpgsql security definer set search_path=''
as $function$
declare editor uuid:=auth.uid();
declare saved uuid;
begin
 if editor is null or not exists(select 1 from engine_v2.command_center_owners o where o.user_id=editor)
 then return null; end if;
 if p_id is null or p_client is null or p_client not in ('mike','missy','juan','darcy')
  or p_title is null or length(btrim(p_title)) not between 3 and 120
  or p_instructions is null or length(btrim(p_instructions)) not between 10 and 4000
 then raise exception 'Invalid draft update' using errcode='22023'; end if;
 update engine_v2.command_center_assignment_drafts
 set client=p_client,title=btrim(p_title),instructions=btrim(p_instructions),updated_at=now()
 where id=p_id and owner_id=editor and status='draft'
 returning id into saved;
 if saved is null then raise exception 'Draft not found or cannot be modified' using errcode='22023'; end if;
 return jsonb_build_object('id',saved,'status','draft','released',false);
end
$function$;
revoke all on function public.alpha_v2_command_center_update_draft(uuid,text,text,text) from public,anon;
grant execute on function public.alpha_v2_command_center_update_draft(uuid,text,text,text) to authenticated;
