import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createHash,generateKeyPairSync,sign} from 'node:crypto';
import {makeMikeBoundedPilotProofReview} from './mike-bounded-pilot-proof.review.mjs';
import {dimensions} from './mike-bounded-pilot.review.mjs';
const roles=['scope','risk','enforcement','grant','revocation','launch','terminal'];
const h=x=>createHash('sha256').update(x).digest('hex'),hex=x=>x.repeat(64),sha=x=>x.repeat(40);
const stable=x=>Array.isArray(x)?'['+x.map(stable).join(',')+']':x!==null&&typeof x==='object'?'{'+Object.keys(x).sort().map(k=>JSON.stringify(k)+':'+stable(x[k])).join(',')+'}':JSON.stringify(x);
const keys=Object.fromEntries(roles.map(r=>[r,generateKeyPairSync('ed25519')]));
const trust=Object.fromEntries(roles.map(r=>{const d=keys[r].publicKey.export({type:'spki',format:'der'});return [r,{spkiHex:d.toString('hex'),sha256:h(d)}];}));
const original='82c04237483c2e89478310e3517e2cfc4ab3d7c7e4bf38b46b5d1c802251c43c', inst='alpha-v2-8019-'+original, source=sha('a'), revision=sha('b'), release=sha('c'), account=hex('d'), org=hex('e'), session='12345678-1234-1234-1234-123456789abc';
const make=()=>{
 let clock=1000000,head=revision,readCount=0;
 const m={version:1,assignmentId:'8019',projectRef:'zkmpjxqalntloinlaxmh',candidateSha:'d39a24009d420f00e1d9bc6b0715f4a326a32069',originalManifest:original,originalInstance:inst,runnerReleaseSha:release,accountScopeDigest:account,organizationScopeDigest:org,budget:[10,10,10,10,1000,10,10],operations:[{slot:1,operationId:'baseline_fixture',operationDigest:hex('1'),budget:[5,5,5,5,1000,5,5]}]};
 const md=h(stable(m));
 function signed(role,p,signAs=role,rawText){const raw=Buffer.from(rawText??stable(p));return {payload:raw.toString('base64'),signature:sign(null,raw,keys[signAs].privateKey).toString('base64')};}
 const data={};
 function common(role,extra){return {kind:'mike-bounded-pilot-'+role+'-v1',version:1,purpose:'review-only',manifestDigest:md,signerSourceSha:source,issuedAt:999000,expiresAt:1050000,...extra};}
 const payloads={};
 const set=(role,p,signAs)=>{payloads[role]=p;data[role]=signed(role,p,signAs);return h(Buffer.from(data[role].payload,'base64'));};
 const scope=set('scope',common('scope',{accountScopeDigest:account,organizationScopeDigest:org,workersPlan:'free',supabasePlan:'free',scopeEvidenceDigest:hex('2')}));
 const risk=set('risk',common('risk',{scopeDigest:scope,residualSharedQuotaInterruptionAccepted:true,additionalSpendCents:0,productionAllowed:false,customerDataAllowed:false}));
 const enforcement=set('enforcement',common('enforcement',{scopeDigest:scope,resourceProofDigests:Object.fromEntries(dimensions.map((k,i)=>[k,h('proof'+i)])),mode:'review-only'}));
 const grant=set('grant',common('grant',{scopeDigest:scope,riskDigest:risk,enforcementDigest:enforcement,grantId:'12345678-1234-1234-1234-123456789abd',additionalSpendCents:0,productionAllowed:false,customerDataAllowed:false}));
 set('revocation',common('revocation',{revokedDigests:[],revokedGrantIds:[]}));
 const debit={grantDigest:grant,slot:1,operationDigest:hex('1'),receiptDigest:hex('3'),debitAt:999000,budgetMs:1000,outcome:null};
 const provider={sessionId:session,startTime:999050,endTime:999550,closeReason:1};
 const shared={grantDigest:grant,slot:1,operationDigest:hex('1'),debitReceiptDigest:debit.receiptDigest,sessionId:session};
 const launch=set('launch',common('launch',{...shared,issuedAt:999100,debitAt:999000,browserBudgetMs:1000}));
 set('terminal',common('terminal',{...shared,issuedAt:999700,launchDigest:launch,startTime:provider.startTime,endTime:provider.endTime,closeReason:1,observedAt:999600,outcome:'success',outcomeEvidenceDigest:hex('4')}));
 const publication={manifest:m,...Object.fromEntries(['scope','risk','enforcement','grant','revocation'].map(k=>[k,data[k]]))};
 const registration={assignmentId:'8019',manifestDigest:original,instanceId:inst,signerCommit:'e944d70f9fdf835989c062e1c8df6a97dc15fe15',completionCount:0};
 const cfg={keys:structuredClone(trust),signerSourceSha:source,runnerReleaseSha:release,accountScopeDigest:account,organizationScopeDigest:org,readSignerRevision:async()=>head,readPublished:async()=>publication,readOriginal:async()=>registration,readProviderSession:async()=>{readCount++;return provider;},readDebit:async()=>debit,now:()=>clock};
 return {cfg,publication,data,payloads,registration,debit,provider,md,grant,readCount:()=>readCount,setTime:v=>clock=v,setHead:v=>head=v,resign:(r,delta,signAs)=>{const p={...payloads[r],...delta};set(r,p,signAs);if(Object.hasOwn(publication,r))publication[r]=data[r];},signed};
};
function denied(r){assert.equal(r.signedClaimsVerified,false);assert.equal(r.hold,true);assert.equal(r.automaticRetry,false);assert.equal(r.executionAuthorized,false);assert.equal(r.activationAuthorized,false);assert.equal(r.migrationAuthorized,false);}
async function auth(f){return (await makeMikeBoundedPilotProofReview(f.cfg)).reviewAuthorization();}
async function terminal(f){return (await makeMikeBoundedPilotProofReview(f.cfg)).reviewTerminal(1,f.data.launch,f.data.terminal);}
test('seven independent Ed25519 role pins verify review claims only',async()=>{const f=make(),r=await auth(f);assert.equal(r.signedClaimsVerified,true);assert.equal(r.manifestDigest,f.md);assert.equal(r.grantDigest,f.grant);assert.equal(r.liveOwnerApprovalVerified,false);assert.equal(r.providerHardBoundsVerified,false);assert.equal(r.plan.reviewable,true);assert.equal(r.hold,true);assert.equal(r.executionAuthorized,false);assert.equal(f.readCount(),0);});
test('terminal requires signed, persisted and independently read provider proof, holds even success',async()=>{const f=make(),r=await terminal(f);assert.equal(r.signedClaimsVerified,true);assert.equal(r.closureAccepted,true);assert.equal(r.hold,true);assert.equal(r.executionAuthorized,false);assert.equal(r.providerHardBoundsVerified,false);assert.equal(f.readCount(),1);});
for(const role of ['scope','risk','enforcement','grant','revocation'])test('tampered '+role+' signature denied',async()=>{const f=make();f.publication[role].signature=Buffer.alloc(64).toString('base64');denied(await auth(f));});
for(const role of ['scope','risk','enforcement','grant','revocation'])test('wrong key for '+role+' denied',async()=>{const f=make();f.resign(role,{},role==='scope'?'risk':'scope');denied(await auth(f));});
for(const [label,mutate] of [
 ['manifest operation budget changed',f=>f.publication.manifest.operations[0].budget[0]++],
 ['wrong client assignment',f=>f.publication.manifest.assignmentId='8020'],
 ['wrong original',f=>f.publication.manifest.originalManifest=hex('9')],
 ['wrong runner',f=>f.publication.manifest.runnerReleaseSha=sha('0')],
 ['wrong project',f=>f.publication.manifest.projectRef='production'],
 ['wrong account scope',f=>f.publication.manifest.accountScopeDigest=hex('0')],
 ['unknown manifest field',f=>f.publication.manifest.execute=true],
 ['registration previously completed',f=>f.registration.completionCount=1],
 ['wrong original signer',f=>f.registration.signerCommit=sha('f')],
 ['scope claims paid plan',f=>f.resign('scope',{workersPlan:'paid'})],
 ['risk not explicitly accepted',f=>f.resign('risk',{residualSharedQuotaInterruptionAccepted:false})],
 ['enforcement missing dimensions',f=>f.resign('enforcement',{resourceProofDigests:{}})],
 ['enforcement claims actual execution',f=>f.resign('enforcement',{mode:'execute'})],
 ['grant permits spending',f=>f.resign('grant',{additionalSpendCents:1})],
 ['grant production',f=>f.resign('grant',{productionAllowed:true})],
 ['grant customer data',f=>f.resign('grant',{customerDataAllowed:true})],
 ['grant swapped risk digest',f=>f.resign('grant',{riskDigest:hex('9')})],
 ['grant does not bind signer source',f=>f.resign('grant',{signerSourceSha:sha('0')})],
 ['wrong purpose',f=>f.resign('grant',{purpose:'execute'})],
 ['stale revoke list',f=>f.resign('revocation',{issuedAt:900000,expiresAt:1000001})],
 ['expired grant',f=>f.resign('grant',{expiresAt:999999})],
 ['future grant',f=>f.resign('grant',{issuedAt:1000001})],
 ['revoked grant id',f=>f.resign('revocation',{revokedGrantIds:[f.payloads.grant.grantId]})],
 ['revoked manifest digest',f=>f.resign('revocation',{revokedDigests:[f.md]})],
 ['revoked grant digest',f=>f.resign('revocation',{revokedDigests:[f.grant]})],
 ['invalid revocation record',f=>f.resign('revocation',{revokedDigests:['bad']})],
 ['duplicate prefixed signed JSON key',f=>{let p=f.payloads.grant;f.publication.grant=f.signed('grant',p,'grant','{"version":1,'+stable(p).slice(1));}],
 ['noncanonical signed JSON whitespace',f=>{let p=f.payloads.grant;f.publication.grant=f.signed('grant',p,'grant',' '+stable(p));}],
 ['revocation reader missing',f=>delete f.publication.revocation],
 ['head changed during verification',f=>{let n=0;f.cfg.readSignerRevision=async()=>n++?sha('0'):revision;}],
 ['expired while reading registration',f=>{f.cfg.readOriginal=async()=>{f.setTime(1050001);return f.registration;};}]
])test(label,async()=>{const f=make();mutate(f);denied(await auth(f));});
test('shared key cannot impersonate independence',async()=>{const f=make();f.cfg.keys.risk=f.cfg.keys.scope;await assert.rejects(makeMikeBoundedPilotProofReview(f.cfg));});
test('fingerprint substitution rejected',async()=>{const f=make();f.cfg.keys.risk.sha256=hex('0');await assert.rejects(makeMikeBoundedPilotProofReview(f.cfg));});
test('role key mutation after factory initialization has no effect',async()=>{const f=make(),v=await makeMikeBoundedPilotProofReview(f.cfg);f.cfg.keys.scope=f.cfg.keys.risk;assert.equal((await v.reviewAuthorization()).signedClaimsVerified,true);});
for(const [label,mutate] of [
 ['missing debit',f=>f.cfg.readDebit=async()=>null],
 ['wrong debit grant',f=>f.debit.grantDigest=hex('0')],
 ['wrong debit operation',f=>f.debit.operationDigest=hex('0')],
 ['already resolved debit',f=>f.debit.outcome='success'],
 ['wrong debit budget',f=>f.debit.budgetMs=1001],
 ['bad launch signature',f=>f.data.launch.signature=Buffer.alloc(64).toString('base64')],
 ['bad terminal signature',f=>f.data.terminal.signature=Buffer.alloc(64).toString('base64')],
 ['wrong launch key',f=>f.resign('launch',{},'terminal')],
 ['wrong terminal key',f=>f.resign('terminal',{},'launch')],
 ['wrong terminal grant',f=>f.resign('terminal',{grantDigest:hex('0')})],
 ['wrong debit receipt',f=>f.resign('terminal',{debitReceiptDigest:hex('0')})],
 ['wrong launch receipt',f=>f.resign('terminal',{launchDigest:hex('0')})],
 ['failed outcome cannot continue',f=>f.resign('terminal',{outcome:'failure'})],
 ['terminal provider missing',f=>f.cfg.readProviderSession=async()=>null],
 ['connection ended but no session end',f=>delete f.provider.endTime],
 ['provider session mismatch',f=>f.provider.sessionId='12345678-1234-1234-1234-123456789abf'],
 ['provider start differs',f=>f.provider.startTime++],
 ['actual provider end differs',f=>f.provider.endTime++],
 ['actual close reason differs',f=>f.provider.closeReason++],
 ['over-budget real matching closure',f=>{f.provider.endTime=1000100;f.resign('terminal',{endTime:1000100,observedAt:1000200,issuedAt:1000300});f.setTime(1000400);}],
 ['provider timestamp after observation',f=>f.resign('terminal',{observedAt:999100})],
 ['revoked launch digest',f=>f.resign('revocation',{revokedDigests:[h(Buffer.from(f.data.launch.payload,'base64'))]})],
 ['revoked terminal digest',f=>f.resign('revocation',{revokedDigests:[h(Buffer.from(f.data.terminal.payload,'base64'))]})],
 ['revoked at reconciliation',f=>{f.cfg.readProviderSession=async()=>{f.resign('revocation',{revokedDigests:[h(Buffer.from(f.data.terminal.payload,'base64'))]});return f.provider;};}],
 ['debit changed in process',f=>{f.cfg.readProviderSession=async()=>{f.debit.outcome='failure';return f.provider;};}],
 ['provider read exception',f=>{f.cfg.readProviderSession=async()=>{throw Error('no access');};}],
 ['signer revision changed after closure',f=>{f.cfg.readProviderSession=async()=>{f.setHead(sha('f'));return f.provider;};}]
])test(label,async()=>{const f=make();mutate(f);denied(await terminal(f));});
test('terminal slot requiring no browser cannot accept closure',async()=>{const f=make(),v=await makeMikeBoundedPilotProofReview(f.cfg);denied(await v.reviewTerminal(2,f.data.launch,f.data.terminal));});
