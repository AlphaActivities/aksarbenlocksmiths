// Read-only pending review. This port has no public route and no task writes.
// It is deliberately disabled until the restricted registration SQL is reviewed.
const DIGEST=/^[a-f0-9]{64}$/;
const COMMIT=/^[a-f0-9]{40}$/;
const expected=['batchId','manifestDigest','approvalCommit','registrationVerified',
 'taskCount','firstAssignmentId','sourceCommit','sourceRef','allowedPaths'];
export function makeOvernightRegistrationPostgres({env,postgresFactory,enabled=false}={}){
 if(typeof env?.ALPHA_V2_QUEUE?.connectionString!=='string'||
  !env.ALPHA_V2_QUEUE.connectionString.trim()||typeof postgresFactory!=='function')
  throw Error('Restricted overnight registration database unavailable');
 return Object.freeze({
  readRegistration:async({batchId}={})=>{
   if(batchId!=='0800')throw Error('Unapproved overnight registration read scope');
   if(enabled!==true)throw Error('Overnight registration transport disabled');
   const sql=postgresFactory(env.ALPHA_V2_QUEUE.connectionString,{
    max:1,prepare:false,fetch_types:false,connect_timeout:10
   });
   if(typeof sql!=='function'||typeof sql.end!=='function')
    throw Error('Trusted registration database client unavailable');
   try{
    const rows=await sql`select engine_v2.overnight_read_registration(${batchId}) as registration`;
    if(!Array.isArray(rows)||rows.length!==1)
     throw Error('Ambiguous overnight registration receipt');
    const r=rows[0]?.registration;
    if(r===null)return null;
    if(!r||typeof r!=='object'||Array.isArray(r)||
     Object.keys(r).sort().join('|')!==expected.slice().sort().join('|')||
     r.batchId!=='0800'||!DIGEST.test(r.manifestDigest??'')||
     !COMMIT.test(r.approvalCommit??'')||
     r.approvalCommit!=='bd0a41001e20133e9f1274b17ccbc6848ab29873'||
     r.registrationVerified!==true||r.taskCount!==1||r.firstAssignmentId!==8018||
     r.sourceRef!=='preview/cloudflare'||
     r.sourceCommit!=='61a05e351c739933f35bf91bd21533b20cedf89f'||
     !Array.isArray(r.allowedPaths)||r.allowedPaths.length!==1||
     r.allowedPaths[0]!=='src/admin/admin.css')
     throw Error('Untrusted overnight registration receipt');
    return Object.freeze({...r,allowedPaths:Object.freeze([...r.allowedPaths])});
   }finally{await sql.end({timeout:5})}
  }
 });
}
