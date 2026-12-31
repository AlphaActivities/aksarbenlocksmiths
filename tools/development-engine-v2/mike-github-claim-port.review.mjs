// Disposable fixed RPC port. No arbitrary SQL or credentials exposed to intake.
// The trusted transport must authenticate the fixture login and COMMIT before
// returning the callback's result. Uncertain commit is never retried.
const query='SELECT session_user::text AS login,current_user::text AS effective,engine_v2_mike_github_claim_fixture.claim_and_debit($1::integer,$2::text,$3::text,$4::text,$5::text,$6::text,$7::text,$8::text,$9::text) AS admitted';
const hex=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x);
const fields=['slot','grantDigest','manifestDigest','operationDigest','releaseDigest','runNonce','runId','checkRunId','jtiDigest'];
const result=(status,value=null)=>Object.freeze({status,result:value,reviewOnly:true,hold:true,executionAuthorized:false,activationAuthorized:false});
export function makeClaimDebitPortReview({mode,transaction}){
 if(mode!=='disposable-fixture-only'||typeof transaction!=='function')throw Error('fixture only');
 let attempted=false;
 return async(input)=>{
  if(attempted)return result('held');
  if(!input||Object.getPrototypeOf(input)!==Object.prototype||Reflect.ownKeys(input).length!==fields.length||!fields.every(k=>Object.hasOwn(Object.getOwnPropertyDescriptor(input,k)??{},'value'))||!Number.isInteger(input.slot)||input.slot<1||input.slot>6||!['grantDigest','manifestDigest','operationDigest','releaseDigest','runNonce','jtiDigest'].every(k=>hex(input[k]))||!['runId','checkRunId'].every(k=>typeof input[k]==='string'&&/^[0-9]{1,30}$/.test(input[k])))return result('invalid');
  attempted=true;
  const params=fields.map(k=>input[k]);
  let returned,called=false;
  try{
   const committed=await transaction(async execute=>{
    if(called||typeof execute!=='function')throw Error('invalid fixture transaction');
    called=true;
    const rows=await execute(query,params);
    if(!Array.isArray(rows)||rows.length!==1||rows[0]?.login!=='mike_github_intake_fixture'||rows[0]?.effective!==rows[0].login||typeof rows[0]?.admitted!=='boolean')throw Error('wrong fixture identity');
    returned=Object.freeze({admitted:rows[0].admitted});return returned;
   });
   if(!called||!returned||committed!==returned)return result('uncertain');
   return result(returned.admitted?'fixture-result':'denied',returned.admitted);
  }catch{return result('uncertain')}
 };
}
