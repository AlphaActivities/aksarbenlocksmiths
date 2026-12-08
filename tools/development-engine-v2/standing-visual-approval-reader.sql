-- Read only, signer pinned batch 002 durable approval for private trusted runner.
-- No general SELECT rights on RLS protected tables are granted.
-- Existing per-batch registration and permanent independent signer remain intact.
create or replace function engine_v2.standing_visual_approval(p_id text)
returns table(manifest jsonb,approval_commit text)
language sql security definer
set search_path=pg_catalog
stable
as $fn$
 select b.manifest,a.approval_commit
 from engine_v2.dynamic_batches b
 join engine_v2.approval_registry a on a.batch_id=b.batch_id
 where p_id='002' and b.batch_id='002'
   and a.approval_commit='7bbd819bec4971a6b465006bfae877f8ab2abbd9'
   and b.manifest->>'batchId'='002'
   and b.manifest->>'client'='mike'
   and b.manifest->'policy'=
     '{"additionalSpend":0,"productionAllowed":false,"noLiveCustomerDataWrites":true,"stagingOnlyAfterTests":true,"stopOnUnverifiedFailure":true,"autonomousExecutionRequired":true}'::jsonb
$fn$;
revoke all on function engine_v2.standing_visual_approval(text)
 from public,anon,authenticated,service_role,alpha_v2_standing_provisioner;
grant execute on function engine_v2.standing_visual_approval(text)
 to alpha_v2_runner;
