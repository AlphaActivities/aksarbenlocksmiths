-- Proposed additive migration, NOT applied to an existing database.
-- The Worker must verify the current signed standing grant and revocation ledger
-- before invoking this function. SQL alone is NOT a substitute for that check.
-- A separate NOLOGIN role prevents the existing runner from self-registering.
create role alpha_v2_standing_provisioner nologin;
grant usage on schema engine_v2 to alpha_v2_standing_provisioner;
create function engine_v2.standing_preview_register(p_id text,p_manifest jsonb) returns boolean
language plpgsql security definer set search_path=pg_catalog as $fn$
declare
 task jsonb;
 execution jsonb;
 target jsonb;
 dependency jsonb;
 position_count integer:=0;
 total_size integer:=0;
 task_count integer;
 mode text;
 target_count integer;
 deps integer[];
 previous_deps integer[];
begin
 if p_id is null or p_id !~ '^[0-9]{3,12}$'
    or coalesce(jsonb_typeof(p_manifest),'null')<>'object'
    or p_manifest->>'batchId' is distinct from p_id
    or p_manifest->>'client' is distinct from 'mike'
    or p_manifest->'policy' is distinct from
      '{"additionalSpend":0,"productionAllowed":false,"stagingOnlyAfterTests":true,"stopOnUnverifiedFailure":true,"noLiveCustomerDataWrites":true,"autonomousExecutionRequired":true}'::jsonb
    or coalesce(jsonb_typeof(p_manifest->'tasks'),'null')<>'array' then
  raise exception 'Standing preview manifest refused';
 end if;
 task_count:=jsonb_array_length(p_manifest->'tasks');
 if task_count<1 or task_count>2 then raise exception 'Standing preview task limit'; end if;
 for task in select value from jsonb_array_elements(p_manifest->'tasks') loop
  position_count:=position_count+1;
  if coalesce(jsonb_typeof(task),'null')<>'object'
    or (task->>'position')::int is distinct from position_count
    or length(btrim(coalesce(task->>'objective','')))=0
    or length(btrim(coalesce(task->>'acceptance','')))=0
    or coalesce(jsonb_typeof(task->'dependsOn'),'null')<>'array' then
   raise exception 'Standing preview task invalid';
  end if;
  deps:=array[]::integer[];
  for dependency in select value from jsonb_array_elements(task->'dependsOn') loop
   if jsonb_typeof(dependency)<>'number' or dependency::text !~ '^[0-9]+$'
      or (dependency::text)::integer<1 or (dependency::text)::integer>=position_count
      or (dependency::text)::integer=any(deps) then
    raise exception 'Standing preview dependency invalid';
   end if;
   deps:=array_append(deps,(dependency::text)::integer);
  end loop;
  execution:=task->'execution';
  mode:=execution->>'mode';
  if coalesce(execution->>'base','') !~ '^[a-f0-9]{40} then raise exception 'Standing preview base invalid'; end if;
  if mode='scoped-ai-multi' then
   if coalesce(jsonb_typeof(execution->'targets'),'null')<>'array' then raise exception 'Standing targets invalid'; end if;
   target_count:=jsonb_array_length(execution->'targets');
   if target_count<>2 then raise exception 'Standing AI target limit'; end if;
   for target in select value from jsonb_array_elements(execution->'targets') loop
    if target->>'path' not in ('src/admin/Entrance.tsx','src/admin/admin.css')
      or length(target->>'anchor') not between 12 and 500
      or (target->>'maxReplacementChars')::int not between 100 and 4000 then
      raise exception 'Standing AI target rejected';
    end if;
    total_size:=total_size+(target->>'maxReplacementChars')::int;
   end loop;
   if (select count(distinct x->>'path') from jsonb_array_elements(execution->'targets') x)<>2
     then raise exception 'Duplicate standing target'; end if;
  elsif mode='approved-edits' then
   if coalesce(jsonb_typeof(execution->'edits'),'null')<>'array' then raise exception 'Standing edits invalid'; end if;
   target_count:=jsonb_array_length(execution->'edits');
   if target_count<1 or target_count>4 then raise exception 'Standing patch count rejected'; end if;
   for target in select value from jsonb_array_elements(execution->'edits') loop
    if target->>'path' not in ('src/admin/Entrance.tsx','src/admin/admin.css')
      or length(coalesce(target->>'before',''))<1
      or length(coalesce(target->>'after',''))<1
      or target->>'before'=target->>'after'
      or length(target->>'after')>4000 then
     raise exception 'Standing patch rejected';
    end if;
    total_size:=total_size+length(target->>'before')+length(target->>'after');
   end loop;
   if (select count(distinct x->>'path') from jsonb_array_elements(execution->'edits') x)<>target_count
     then raise exception 'Duplicate standing patch'; end if;
  else
   raise exception 'Standing preview execution mode refused';
  end if;
 end loop;
 if total_size>12000 then raise exception 'Standing preview size limit'; end if;
 insert into engine_v2.dynamic_batches(batch_id,manifest)
 values(p_id,p_manifest) on conflict(batch_id) do nothing;
 if not exists(select 1 from engine_v2.dynamic_batches where batch_id=p_id and manifest=p_manifest)
   then raise exception 'Standing immutable manifest conflict'; end if;
 position_count:=0;
 for task in select value from jsonb_array_elements(p_manifest->'tasks') loop
  position_count:=position_count+1;
  select array(select value::integer from jsonb_array_elements_text(task->'dependsOn')) into deps;
  insert into engine_v2.dynamic_tasks(batch_id,task_position,dependencies)
  values(p_id,position_count,deps) on conflict(batch_id,task_position) do nothing;
  select dependencies into previous_deps from engine_v2.dynamic_tasks
  where batch_id=p_id and task_position=position_count;
  if previous_deps is distinct from deps then raise exception 'Standing task conflict'; end if;
 end loop;
 return true;
end
$fn$;
revoke all on function engine_v2.standing_preview_register(text,jsonb) from public,anon,authenticated,alpha_v2_runner;
grant execute on function engine_v2.standing_preview_register(text,jsonb) to alpha_v2_standing_provisioner;
 then raise exception 'Standing preview base invalid'; end if;
  if mode='scoped-ai-multi' then
   if coalesce(jsonb_typeof(execution->'targets'),'null')<>'array' then raise exception 'Standing targets invalid'; end if;
   target_count:=jsonb_array_length(execution->'targets');
   if target_count<>2 then raise exception 'Standing AI target limit'; end if;
   for target in select value from jsonb_array_elements(execution->'targets') loop
    if target->>'path' not in ('src/admin/Entrance.tsx','src/admin/admin.css')
      or length(target->>'anchor') not between 12 and 500
      or (target->>'maxReplacementChars')::int not between 100 and 4000 then
      raise exception 'Standing AI target rejected';
    end if;
    total_size:=total_size+(target->>'maxReplacementChars')::int;
   end loop;
   if (select count(distinct x->>'path') from jsonb_array_elements(execution->'targets') x)<>2
     then raise exception 'Duplicate standing target'; end if;
  elsif mode='approved-edits' then
   if coalesce(jsonb_typeof(execution->'edits'),'null')<>'array' then raise exception 'Standing edits invalid'; end if;
   target_count:=jsonb_array_length(execution->'edits');
   if target_count<1 or target_count>4 then raise exception 'Standing patch count rejected'; end if;
   for target in select value from jsonb_array_elements(execution->'edits') loop
    if target->>'path' not in ('src/admin/Entrance.tsx','src/admin/admin.css')
      or length(coalesce(target->>'before',''))<1
      or length(coalesce(target->>'after',''))<1
      or target->>'before'=target->>'after'
      or length(target->>'after')>4000 then
     raise exception 'Standing patch rejected';
    end if;
    total_size:=total_size+length(target->>'before')+length(target->>'after');
   end loop;
   if (select count(distinct x->>'path') from jsonb_array_elements(execution->'edits') x)<>target_count
     then raise exception 'Duplicate standing patch'; end if;
  else
   raise exception 'Standing preview execution mode refused';
  end if;
 end loop;
 if total_size>12000 then raise exception 'Standing preview size limit'; end if;
 insert into engine_v2.dynamic_batches(batch_id,manifest)
 values(p_id,p_manifest) on conflict(batch_id) do nothing;
 if not exists(select 1 from engine_v2.dynamic_batches where batch_id=p_id and manifest=p_manifest)
   then raise exception 'Standing immutable manifest conflict'; end if;
 position_count:=0;
 for task in select value from jsonb_array_elements(p_manifest->'tasks') loop
  position_count:=position_count+1;
  select array(select value::integer from jsonb_array_elements_text(task->'dependsOn')) into deps;
  insert into engine_v2.dynamic_tasks(batch_id,task_position,dependencies)
  values(p_id,position_count,deps) on conflict(batch_id,task_position) do nothing;
  select dependencies into previous_deps from engine_v2.dynamic_tasks
  where batch_id=p_id and task_position=position_count;
  if previous_deps is distinct from deps then raise exception 'Standing task conflict'; end if;
 end loop;
 return true;
end
$fn$;
revoke all on function engine_v2.standing_preview_register(text,jsonb) from public,anon,authenticated;
grant execute on function engine_v2.standing_preview_register(text,jsonb) to alpha_v2_runner;
