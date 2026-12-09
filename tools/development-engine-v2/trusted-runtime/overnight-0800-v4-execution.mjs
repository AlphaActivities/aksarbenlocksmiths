import {requireOvernight0800BrowserCapacity} from './overnight-0800-browser-launcher.mjs';
import {readOvernightV4BrowserReceipt} from './overnight-0800-browser-receipt.mjs';
import {verifyOvernight0800ThroughPrivateBinding} from './overnight-0800-service-verifier.mjs';
import {readPublishedOvernight0800V4} from './overnight-0800-v4-verifier.mjs';
import {makeOvernight0800DeploymentReader} from './overnight-0800-deployment-reader.mjs';
import {publishVerifiedOvernightV4Staging,readStagingReceipt} from './dynamic-staging.mjs';
import {verifyMikeProductionGuards,withMikeGitHubInstallation} from './mike-github-identity.mjs';

const SHA=/^[a-f0-9]{40}$/;
const DIGEST=/^[a-f0-9]{64}$/;
const UUID=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/;

// These functions are private Workflow operations. Registration is an
// independent administrator operation after publication by the owner signer.
export function makeOvernight0800V4Execution({env,postgresFactory}={}){
 if(env?.ALPHA_V2_OVERNIGHT_V4_ENABLED!=='1'||env.WORKERS_FREE_CONFIRMED!=='1'||
    env.ALPHA_V2_OVERNIGHT_SERVICE_VISUAL_ENABLED!=='1'||!env.ALPHA_VISUAL_BROWSER||
    !env.ALPHA_VISUAL_ASSETS||typeof env.ALPHA_V2_QUEUE?.connectionString!=='string'||
    typeof postgresFactory!=='function')
  throw Error('Private v4 execution is disabled');
 const useDb=async operation=>{
  const sql=postgresFactory(env.ALPHA_V2_QUEUE.connectionString,{
   max:1,prepare:false,fetch_types:false,connect_timeout:10});
  try{return await operation(sql)}finally{await sql.end({timeout:5})}
 };
 const authorized=async()=>{
  const registration=await useDb(async sql=>
   (await sql`select engine_v2.overnight_0800_v4_registration() as registration`)[0]?.registration);
  const grant=await readPublishedOvernight0800V4({registered:registration});
  return {grant,registration};
 };
 const getAcceptance=async({candidateSha,candidateDigest,base})=>{
  if(!SHA.test(candidateSha??'')||!DIGEST.test(candidateDigest??''))
   throw Error('Private v4 candidate identity rejected');
  const r=await withMikeGitHubInstallation(env,request=>readOvernightV4BrowserReceipt({
   request,commit:candidateSha,candidate:{base,digest:candidateDigest}}));
  if(r.state!=='passed')throw Error('Independent v4 candidate acceptance unavailable');
  return r;
 };
 return Object.freeze({
  async claimAccepted({candidateSha,candidateDigest}){
   const {grant}=await authorized();
   const {receipt:candidate}=await getAcceptance({candidateSha,candidateDigest,base:grant.sourceCommit});
   const deployment=await makeOvernight0800DeploymentReader({
    binding:env.ALPHA_VISUAL_ASSETS,
    readStagingReceipt:commit=>withMikeGitHubInstallation(env,request=>readStagingReceipt(request,commit))
   })(grant.sourceCommit);
   if(deployment.receipt.version!==grant.sourceWorkerVersion)
    throw Error('Signed baseline Worker is no longer active');
   await requireOvernight0800BrowserCapacity(env);
   if((await authorized()).grant.signerCommit!==grant.signerCommit)throw Error('V4 grant changed');
   const lease=await useDb(async sql=>(await sql`select engine_v2.overnight_0800_v4_claim(
    ${grant.signerCommit},${grant.manifestDigest},${candidate.sha},${candidate.digest},
    ${candidate.runId}::bigint) as result`)[0]?.result);
   if(lease?.assignmentId!=='8018'||lease.revision!==1||!UUID.test(lease.lease??''))
    throw Error('Durable v4 claim response rejected');
   return lease;
  },
  async promoteAccepted({candidateSha,candidateDigest,lease}){
   if(!UUID.test(lease??''))throw Error('Private v4 promotion needs the active lease');
   const {grant}=await authorized();
   const {receipt:accepted,candidateFiles}=await getAcceptance({candidateSha,candidateDigest,base:grant.sourceCommit});
   const fresh=await authorized();
   if(fresh.grant.signerCommit!==grant.signerCommit)throw Error('V4 grant changed');
   const active=await useDb(async sql=>(await sql`select engine_v2.overnight_0800_v4_active_lease(
    ${grant.signerCommit},${grant.manifestDigest},${candidateSha},${candidateDigest},
    ${accepted.runId}::bigint,${lease}::uuid) as result`)[0]?.result);
   if(active!==true)throw Error('Private v4 promotion lease not active');
   return withMikeGitHubInstallation(env,request=>publishVerifiedOvernightV4Staging({
    request,grant,accepted,candidate:candidateFiles,
    verifyGuards:()=>verifyMikeProductionGuards(request,env.GITHUB_APP_ID,{
     branch:{id:28337329,updatedAt:'2026-11-29T13:48:53.979Z'},
     tag:{id:28337691,updatedAt:'2026-11-29T14:02:20.585Z'}
    })
   }));
  },
  async finishVerified({candidateSha,candidateDigest,stagingCommit,lease}){
   if(!UUID.test(lease??'')||!SHA.test(stagingCommit??''))
    throw Error('Private v4 completion scope rejected');
   const {grant,registration}=await authorized();
   const scope={batchId:'0800',assignmentId:'8018',candidateSha,candidateDigest,
    stagingCommit,candidateBase:grant.sourceCommit};
   const visual=await verifyOvernight0800ThroughPrivateBinding({env,scope,registration});
   const fresh=await authorized();
   if(fresh.grant.signerCommit!==grant.signerCommit)throw Error('V4 grant changed');
   const receipt={verified:true,assignmentId:'8018',approvalCommit:grant.signerCommit,
    manifestDigest:grant.manifestDigest,candidateSha,digest:candidateDigest,
    browserRunId:visual.browserRunId,stagingCommit,stagingVersion:visual.version,
    stagingRunId:visual.stagingRunId,visualEvidenceDigest:visual.evidenceDigest};
   const saved=await useDb(async sql=>(await sql`select engine_v2.overnight_0800_v4_finish(
    ${grant.signerCommit},${grant.manifestDigest},1::bigint,${lease}::uuid,
    ${JSON.stringify(receipt)}::jsonb) as result`)[0]?.result);
   if(!saved||Object.keys(saved).length!==Object.keys(receipt).length||
      Object.entries(receipt).some(([key,value])=>saved[key]!==value))
    throw Error('Durable v4 completion readback rejected');
   return saved;
  }
 });
}
