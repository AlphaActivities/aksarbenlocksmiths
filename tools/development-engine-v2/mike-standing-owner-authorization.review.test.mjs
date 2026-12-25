import test from 'node:test';
import assert from 'node:assert/strict';
import {generateKeyPairSync,createHash,sign} from 'node:crypto';
import {makeStandingOwnerAuthorizationReview} from './mike-standing-owner-authorization.review.mjs';
const {privateKey,publicKey}=generateKeyPairSync('ed25519');
const spki=publicKey.export({format:'der',type:'spki'});
const now=1780000000000, commit='a'.repeat(40), migration='b'.repeat(64), head='c'.repeat(40);
const checks=[[450373096,'pull_request'],[443701406,'pull_request'],[456844118,'pull_request'],[456932057,'pull_request'],[456850208,'pull_request'],[456878365,'pull_request'],[459800496,'pull_request'],[456974232,'push'],[456844118,'push']].map(([workflowId,event],i)=>({workflowId,event,runId:i+1}));
function fixture(change=()=>{},override={}){
 const a={kind:'alpha-v2-mike-owner-policy-v2',approvalId:'d'.repeat(64),ownerId:208182325,repository:'AlphaActivities/aksarbenlocksmiths',assignmentId:'8019',originalManifest:'82c04237483c2e89478310e3517e2cfc4ab3d7c7e4bf38b46b5d1c802251c43c',reviewedCommit:commit,migrationDigest:migration,scope:'mike-private-staging',productionAllowed:false,customerDataAccess:false,additionalSpendCents:0,historicalProvenanceVerified:false,freshBaselineApproved:true,protectedApprovalRunId:20,issuedAt:now-10,validUntilRevoked:true,executionAuthorized:false,checks:structuredClone(checks)};
 change(a);
 const bytes=Buffer.from(JSON.stringify(a));
 const artifact={manifest:bytes.toString('base64'),signature:sign(null,bytes,privateKey).toString('base64'),publicKeySpki:spki.toString('base64')};
 const comment='APPROVE STANDING MIKE 8019 '+createHash('sha256').update(JSON.stringify({reviewedCommit:commit,migrationDigest:migration,checks,protectedApprovalRunId:20})).digest('hex');
 const approval={repository:'AlphaActivities/alpha-v2-independent-signer',runId:20,workflowId:10,event:'workflow_dispatch',ref:'refs/heads/main',environment:'alpha-v2-signing',state:'approved',reviewerId:208182325,conclusion:'success',comment,preflightConclusion:'success',signConclusion:'success'};
 const readWorkflowRun=async id=>{const c=checks.find(x=>x.runId===id);return {...c,repository:'AlphaActivities/aksarbenlocksmiths',headSha:commit,status:'completed',conclusion:'success',completedAt:now-30};};
 return makeStandingOwnerAuthorizationReview({trustedSignerFingerprint:createHash('sha256').update(spki).digest('hex'),reviewedCommit:commit,migrationDigest:migration,signerWorkflowId:10,readSignerHead:async()=>head,readOwnerEnvelopeAt:async()=>artifact,readRevocationsAt:async()=>({version:1,revokedIds:[]}),readProtectedApproval:async()=>approval,readWorkflowRun,now:()=>now,...override});
}
test('valid owner approval and machine tests remain non-executable, not independent human review',async()=>{const r=await fixture()();assert.equal(r.ownerAuthorized,true);assert.equal(r.machineVerificationPassed,true);assert.equal(r.executionAuthorized,false);assert.equal(r.independentHumanReview,false);assert.equal(r.historicalProvenanceVerified,false);});
for(const [name,change] of [
 ['wrong owner',a=>a.ownerId=1],['production',a=>a.productionAllowed=true],['paid spend',a=>a.additionalSpendCents=1],
 ['customer data',a=>a.customerDataAccess=true],['invented historical proof',a=>a.historicalProvenanceVerified=true],
 ['unapproved fallback',a=>a.freshBaselineApproved=false],['wrong assignment',a=>a.assignmentId='8020'],
 ['wrong revision',a=>a.reviewedCommit='e'.repeat(40)],['changed migration',a=>a.migrationDigest='e'.repeat(64)],
 ['missing check',a=>a.checks.pop()],['duplicate check ID',a=>a.checks[1].runId=a.checks[0].runId],
 ['legacy expiration field',a=>a.expiresAt=now],['not standing',a=>a.validUntilRevoked=false],['future issue',a=>a.issuedAt=now+1],['legacy v1',a=>a.kind='alpha-v2-mike-owner-policy-v1'],
 ['execution permission',a=>a.executionAuthorized=true]
])test('reject '+name,async()=>{await assert.rejects(fixture(change));});
test('reject revoked policy',async()=>{await assert.rejects(fixture(undefined,{readRevocationsAt:async()=>({version:1,revokedIds:['d'.repeat(64)]})}));});
test('reject untrusted key',async()=>{await assert.rejects(fixture(undefined,{trustedSignerFingerprint:'0'.repeat(64)}));});
test('reject missing protected approval',async()=>{await assert.rejects(fixture(undefined,{readProtectedApproval:async()=>null}));});
test('reject provider failure',async()=>{await assert.rejects(fixture(undefined,{readWorkflowRun:async()=>({conclusion:'failure'})}));});
test('reject signer revision drift',async()=>{let n=0;await assert.rejects(fixture(undefined,{readSignerHead:async()=>n++? 'f'.repeat(40):head}));});
test('reject missing signature',async()=>{await assert.rejects(fixture(undefined,{readOwnerEnvelopeAt:async()=>({})}));});
test('reject protected approval without the exact reviewed decision',async()=>{await assert.rejects(fixture(undefined,{readProtectedApproval:async()=>({repository:'AlphaActivities/alpha-v2-independent-signer',runId:20,workflowId:10,event:'workflow_dispatch',ref:'refs/heads/main',environment:'alpha-v2-signing',state:'approved',reviewerId:208182325,conclusion:'success',comment:'wrong',preflightConclusion:'success',signConclusion:'success'})}));});

test('valid after ten years but still no execution authorization',async()=>{const result=await fixture(undefined,{now:()=>now+10*365*86400000})();assert.equal(result.validUntilRevoked,true);assert.equal(result.executionAuthorized,false);assert.equal(Object.hasOwn(result,'expiresAt'),false);});
test('missing or malformed revocation ledger fails closed even years later',async()=>{for(const ledger of [null,{version:1,revokedIds:['invalid']},{version:2,revokedIds:[]}])await assert.rejects(fixture(undefined,{now:()=>now+365*86400000,readRevocationsAt:async()=>ledger}));});
