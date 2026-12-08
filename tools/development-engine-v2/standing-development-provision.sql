-- Bounded pilot registration for standing visual grant v2.
-- Signed grant verification and revocation checks happen in the independently
-- trusted private provisioner BEFORE this routine is called. Never expose
-- this routine to the normal runner, service API roles or browser.
-- No automatic activation of Batch 002 occurs when this function is installed.
create or replace function engine_v2.standing_visual_register(
 p_id text,p_manifest jsonb,p_signer_commit text) returns boolean
language plpgsql security definer set search_path=pg_catalog
as $fn$
declare
 t jsonb;
 e jsonb;
 x jsonb;
 i integer:=0;
 n integer;
 budget integer:=0;
 paths text[];
 dep jsonb;
 saved_deps integer[];
 wanted_deps integer[];
begin
 if p_id is distinct from '002'
   or coalesce(p_signer_commit,'') !~ '^[a-f0-9]{40}$'
   or jsonb_typeof(p_manifest) is distinct from 'object'
   or (p_manifest - array['batchId','client','policy','tasks'])<>'{}'::jsonb
   or p_manifest->>'batchId' is distinct from p_id
   or p_manifest->>'client' is distinct from 'mike'
   or p_manifest->'policy' is distinct from
    '{"additionalSpend":0,"productionAllowed":false,"noLiveCustomerDataWrites":true,"stagingOnlyAfterTests":true,"stopOnUnverifiedFailure":true,"autonomousExecutionRequired":true}'::jsonb
   or jsonb_typeof(p_manifest->'tasks') is distinct from 'array'
 then raise exception 'Standing visual registration unauthorized';end if;
 n:=jsonb_array_length(p_manifest->'tasks');
 if n<1 or n>300 then raise exception 'Standing visual task quantity rejected';end if;
 for t in select value from jsonb_array_elements(p_manifest->'tasks') loop
  i:=i+1;
  if jsonb_typeof(t) is distinct from 'object'
   or (t - array['position','assignmentId','objective','acceptance','dependsOn','execution'])<>'{}'::jsonb
   or jsonb_typeof(t->'position') is distinct from 'number'
   or (t->>'position')::integer is distinct from i
   or t->>'assignmentId' is distinct from lpad((i+10)::text,3,'0')
   or length(btrim(coalesce(t->>'objective','')))<5
   or length(btrim(coalesce(t->>'acceptance','')))<10
   or jsonb_typeof(t->'dependsOn') is distinct from 'array'
  then raise exception 'Standing visual task identity rejected';end if;
  dep:=case when i=1 then '[]'::jsonb else jsonb_build_array(i-1) end;
  if t->'dependsOn' is distinct from dep then raise exception 'Standing visual dependencies rejected';end if;
  e:=t->'execution';
  if jsonb_typeof(e) is distinct from 'object'
   or coalesce(e->>'base','') !~ '^[a-f0-9]{40}$'
  then raise exception 'Standing visual candidate base invalid';end if;
  if e->>'mode'='scoped-ai-multi' then
   if (e - array['mode','base','targets'])<>'{}'::jsonb
    or jsonb_typeof(e->'targets') is distinct from 'array'
    or jsonb_array_length(e->'targets') not between 1 and 2
   then raise exception 'Standing visual AI plan rejected';end if;
   paths:=array[]::text[];
   for x in select value from jsonb_array_elements(e->'targets') loop
    if jsonb_typeof(x) is distinct from 'object'
     or (x - array['path','anchor','maxReplacementChars'])<>'{}'::jsonb
     or x->>'path' not in ('src/admin/main.tsx','src/admin/admin.css')
     or x->>'path'=any(paths)
     or length(coalesce(x->>'anchor','')) not between 12 and 500
     or jsonb_typeof(x->'maxReplacementChars') is distinct from 'number'
     or (x->>'maxReplacementChars')::integer not between 100 and 4000
    then raise exception 'Standing visual AI target rejected';end if;
    paths:=array_append(paths,x->>'path');
    budget:=budget+(x->>'maxReplacementChars')::integer;
   end loop;
  elsif e->>'mode'='approved-edits' then
   if (e - array['mode','base','edits'])<>'{}'::jsonb
    or jsonb_typeof(e->'edits') is distinct from 'array'
    or jsonb_array_length(e->'edits') not between 1 and 2
   then raise exception 'Standing visual patch plan rejected';end if;
   paths:=array[]::text[];
   for x in select value from jsonb_array_elements(e->'edits') loop
    if jsonb_typeof(x) is distinct from 'object'
     or (x - array['path','before','after'])<>'{}'::jsonb
     or x->>'path' not in ('src/admin/main.tsx','src/admin/admin.css')
     or x->>'path'=any(paths)
     or length(coalesce(x->>'before',''))<1
     or length(coalesce(x->>'after',''))<1
     or x->>'before'=x->>'after'
     or length(x->>'after')>4000
    then raise exception 'Standing visual patch target rejected';end if;
    paths:=array_append(paths,x->>'path');
    budget:=budget+length(x->>'before')+length(x->>'after');
   end loop;
  else raise exception 'Standing visual mode rejected';end if;
 end loop;
 if budget>600000 then raise exception 'Standing visual total change budget exceeded';end if;
 insert into engine_v2.dynamic_batches(batch_id,manifest)
 values(p_id,p_manifest) on conflict(batch_id) do nothing;
 if not exists(select 1 from engine_v2.dynamic_batches
   where batch_id=p_id and manifest=p_manifest)
 then raise exception 'Standing visual immutable manifest conflict';end if;
 i:=0;
 for t in select value from jsonb_array_elements(p_manifest->'tasks') loop
  i:=i+1;
  wanted_deps:=case when i=1 then array[]::integer[] else array[i-1] end;
  insert into engine_v2.dynamic_tasks(batch_id,task_position,dependencies)
  values(p_id,i,wanted_deps) on conflict(batch_id,task_position) do nothing;
  select dependencies into saved_deps from engine_v2.dynamic_tasks
   where batch_id=p_id and task_position=i;
  if saved_deps is distinct from wanted_deps
   then raise exception 'Standing visual task receipt conflict';end if;
 end loop;
 insert into engine_v2.approval_registry(batch_id,approval_commit)
 values(p_id,p_signer_commit) on conflict(batch_id) do nothing;
 if not exists(select 1 from engine_v2.approval_registry
   where batch_id=p_id and approval_commit=p_signer_commit)
 then raise exception 'Standing visual approval mismatch';end if;
 return true;
end
$fn$;
revoke all on function engine_v2.standing_visual_register(text,jsonb,text)
 from public,anon,authenticated,service_role,alpha_v2_runner;
grant execute on function engine_v2.standing_visual_register(text,jsonb,text)
 to alpha_v2_standing_provisioner;
