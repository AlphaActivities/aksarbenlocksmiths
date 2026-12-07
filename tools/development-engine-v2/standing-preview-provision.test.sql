-- Disposable Postgres regression test. Never connects to a client database.
set role alpha_v2_standing_provisioner;
do $test$
declare accepted boolean;
begin
 if not engine_v2.standing_preview_register('911','{"batchId":"911","client":"mike","policy":{"additionalSpend":0,"productionAllowed":false,"stagingOnlyAfterTests":true,"stopOnUnverifiedFailure":true,"noLiveCustomerDataWrites":true,"autonomousExecutionRequired":true},"tasks":[{"position":1,"objective":"Synthetic visual preview only","acceptance":"Exact approved patch and independent browser","dependsOn":[],"execution":{"mode":"approved-edits","base":"aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa","edits":[{"path":"src/admin/Entrance.tsx","before":"<Bell size={16} aria-hidden=\"true\" />","after":"<Bell size={26} aria-hidden=\"true\" />"}]}}]}'::jsonb) then raise exception 'Expected valid staging registration'; end if;
 if not engine_v2.standing_preview_register('911','{"batchId":"911","client":"mike","policy":{"additionalSpend":0,"productionAllowed":false,"stagingOnlyAfterTests":true,"stopOnUnverifiedFailure":true,"noLiveCustomerDataWrites":true,"autonomousExecutionRequired":true},"tasks":[{"position":1,"objective":"Synthetic visual preview only","acceptance":"Exact approved patch and independent browser","dependsOn":[],"execution":{"mode":"approved-edits","base":"aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa","edits":[{"path":"src/admin/Entrance.tsx","before":"<Bell size={16} aria-hidden=\"true\" />","after":"<Bell size={26} aria-hidden=\"true\" />"}]}}]}'::jsonb) then raise exception 'Idempotent retry failed'; end if;
 accepted:=false;
 begin
  perform engine_v2.standing_preview_register('912','{"batchId":"912","client":"mike","policy":{"additionalSpend":0,"productionAllowed":true,"stagingOnlyAfterTests":true,"stopOnUnverifiedFailure":true,"noLiveCustomerDataWrites":true,"autonomousExecutionRequired":true},"tasks":[{"position":1,"objective":"Synthetic visual preview only","acceptance":"Exact approved patch and independent browser","dependsOn":[],"execution":{"mode":"approved-edits","base":"aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa","edits":[{"path":"src/admin/Entrance.tsx","before":"<Bell size={16} aria-hidden=\"true\" />","after":"<Bell size={26} aria-hidden=\"true\" />"}]}}]}'::jsonb);
  accepted:=true;
 exception when others then null;
 end;
 if accepted then raise exception 'Production grant escaped restriction'; end if;
 accepted:=false;
 begin
  perform engine_v2.standing_preview_register('913','{"batchId":"913","client":"mike","policy":{"additionalSpend":0,"productionAllowed":false,"stagingOnlyAfterTests":true,"stopOnUnverifiedFailure":true,"noLiveCustomerDataWrites":true,"autonomousExecutionRequired":true},"tasks":[{"position":1,"objective":"Synthetic visual preview only","acceptance":"Exact approved patch and independent browser","dependsOn":[],"execution":{"mode":"approved-edits","base":"aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa","edits":[{"path":"src/admin/auth.ts","before":"<Bell size={16} aria-hidden=\"true\" />","after":"<Bell size={26} aria-hidden=\"true\" />"}]}}]}'::jsonb);
  accepted:=true;
 exception when others then null;
 end;
 if accepted then raise exception 'Source file scope escaped restriction'; end if;
 accepted:=false;
 begin
  perform engine_v2.standing_preview_register('911','{"batchId":"911","client":"mike","policy":{"additionalSpend":0,"productionAllowed":false,"stagingOnlyAfterTests":true,"stopOnUnverifiedFailure":true,"noLiveCustomerDataWrites":true,"autonomousExecutionRequired":true},"tasks":[{"position":1,"objective":"changed","acceptance":"Exact approved patch and independent browser","dependsOn":[],"execution":{"mode":"approved-edits","base":"aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa","edits":[{"path":"src/admin/Entrance.tsx","before":"<Bell size={16} aria-hidden=\"true\" />","after":"<Bell size={26} aria-hidden=\"true\" />"}]}}]}'::jsonb);
  accepted:=true;
 exception when others then null;
 end;
 if accepted then raise exception 'Immutable registration collision accepted'; end if;
end
$test$;
reset role;

-- Single authorized file supported without expanding the permitted paths.
set role alpha_v2_standing_provisioner;
do $single$
declare accepted boolean:=false;
begin
 if not engine_v2.standing_preview_register('915','{"batchId":"915","client":"mike","policy":{"additionalSpend":0,"productionAllowed":false,"stagingOnlyAfterTests":true,"stopOnUnverifiedFailure":true,"noLiveCustomerDataWrites":true,"autonomousExecutionRequired":true},"tasks":[{"position":1,"objective":"Isolated CSS-only gentle bell animation","acceptance":"Independent browser visual verification","dependsOn":[],"execution":{"mode":"scoped-ai-multi","base":"aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa","targets":[{"path":"src/admin/admin.css","anchor":".c1-launch-bell-icon svg { animation: c1-spin 1.4s ease-in-out infinite; }","maxReplacementChars":700}]}}]}'::jsonb)
 then raise exception 'Single-file standing registration rejected'; end if;
 begin
  perform engine_v2.standing_preview_register('916','{"batchId":"916","client":"mike","policy":{"additionalSpend":0,"productionAllowed":false,"stagingOnlyAfterTests":true,"stopOnUnverifiedFailure":true,"noLiveCustomerDataWrites":true,"autonomousExecutionRequired":true},"tasks":[{"position":1,"objective":"Unsafe write","acceptance":"Must reject","dependsOn":[],"execution":{"mode":"scoped-ai-multi","base":"aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa","targets":[{"path":"package.json","anchor":"invalid anchor string","maxReplacementChars":700}]}}]}'::jsonb);
  accepted:=true;
 exception when others then null;
 end;
 if accepted then raise exception 'Unauthorized one-file path accepted'; end if;
end
$single$;
reset role;

set role alpha_v2_runner;
do $runner$
begin
 if not engine_v2.dynamic_submit('911','{"batchId":"911","client":"mike","policy":{"additionalSpend":0,"productionAllowed":false,"stagingOnlyAfterTests":true,"stopOnUnverifiedFailure":true,"noLiveCustomerDataWrites":true,"autonomousExecutionRequired":true},"tasks":[{"position":1,"objective":"Synthetic visual preview only","acceptance":"Exact approved patch and independent browser","dependsOn":[],"execution":{"mode":"approved-edits","base":"aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa","edits":[{"path":"src/admin/Entrance.tsx","before":"<Bell size={16} aria-hidden=\"true\" />","after":"<Bell size={26} aria-hidden=\"true\" />"}]}}]}'::jsonb) then raise exception 'Provisioned immutable manifest unreadable by existing queue'; end if;
end
$runner$;
reset role;
do $verify$
begin
 if (select count(*) from engine_v2.dynamic_batches where batch_id='911')<>1 then raise exception 'Expected one immutable batch'; end if;
 if (select count(*) from engine_v2.dynamic_tasks where batch_id='911' and status='queued')<>1 then raise exception 'Expected one task'; end if;
 if has_function_privilege('anon','engine_v2.standing_preview_register(text,jsonb)','execute')
    or has_function_privilege('authenticated','engine_v2.standing_preview_register(text,jsonb)','execute')
    or has_function_privilege('alpha_v2_runner','engine_v2.standing_preview_register(text,jsonb)','execute')
    or not has_function_privilege('alpha_v2_standing_provisioner','engine_v2.standing_preview_register(text,jsonb)','execute') then raise exception 'Permission boundary failed'; end if;
end
$verify$;
