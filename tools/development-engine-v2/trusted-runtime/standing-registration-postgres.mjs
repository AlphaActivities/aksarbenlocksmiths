// Internal Hyperdrive database adapter for the already-installed, bounded
// engine_v2.standing_visual_register function. The caller MUST validate the
// independent Ed25519 signed grant and owner before invoking this adapter.
// No new database credentials, public endpoint or security-role grants.
const SHA=/^[a-f0-9]{40}$/;
const keys=['src/admin/main.tsx','src/admin/admin.css'];
export function makeStandingRegistrationPorts({env,postgresFactory,enabled=false}){
 if(!env?.ALPHA_V2_QUEUE?.connectionString||
  typeof postgresFactory!=='function')
  throw Error('Private registration database connection unavailable');
 const useDb=async action=>{
  if(enabled!==true)throw Error('Standing development registration disabled');
  const sql=postgresFactory(env.ALPHA_V2_QUEUE.connectionString,{
   max:1,prepare:false,fetch_types:false,connect_timeout:10
  });
  if(typeof sql!=='function'||typeof sql.end!=='function')
   throw Error('Private database client unavailable');
  try{return await action(sql)}
  finally{await sql.end({timeout:5})}
 };
 return {
  registerManifest:async({batchId,manifest,signerCommit})=>{
   if(batchId!=='002'||manifest?.batchId!=='002'||manifest.client!=='mike'||
    manifest.policy?.productionAllowed!==false||
    manifest.policy?.additionalSpend!==0||
    !SHA.test(signerCommit??'')||
    !Array.isArray(manifest.tasks)||manifest.tasks.length<1||manifest.tasks.length>300||
    manifest.tasks.some(t=>!['scoped-ai-multi','approved-edits'].includes(t.execution?.mode)||
      (t.execution.mode==='scoped-ai-multi'?t.execution.targets:t.execution.edits)
       .some(x=>!keys.includes(x.path))))
    throw Error('Standing development database submission outside scope');
   return useDb(async sql=>{
    const rows=await sql`select engine_v2.standing_visual_register(
       ${batchId},${JSON.stringify(manifest)}::jsonb,${signerCommit}
     ) as accepted`;
    if(rows.length!==1||rows[0].accepted!==true)
     throw Error('Durable authorized standing registration refused');
    return true;
   });
  },
  readRegistered:async id=>{
   if(id!=='002')throw Error('Only protected Batch 002 readback permitted');
   return useDb(async sql=>{
    const rows=await sql`
     select b.batch_id,b.manifest,a.approval_commit
     from engine_v2.dynamic_batches b
     join engine_v2.approval_registry a on a.batch_id=b.batch_id
     where b.batch_id=${id}`;
    if(rows.length!==1||!SHA.test(rows[0].approval_commit??''))
     throw Error('Protected registration receipt missing');
    const tasks=await sql`
     select task_position,dependencies,status
     from engine_v2.dynamic_tasks
     where batch_id=${id} order by task_position`;
    if(tasks.length<1||tasks.length>300)
     throw Error('Durable assignment records missing');
    return {batchId:id,approvalCommit:rows[0].approval_commit,
     manifest:rows[0].manifest,tasks:tasks.map(t=>({
      position:t.task_position,dependencies:t.dependencies,status:t.status
     }))};
   });
  }
 };
}
