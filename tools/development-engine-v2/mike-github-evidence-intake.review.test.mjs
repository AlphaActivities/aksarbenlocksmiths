import test from 'node:test';import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';import {deflateSync} from 'node:zlib';
import {makeGithubEvidenceIntakeReview} from './mike-github-evidence-intake.review.mjs';
import {makeClaimDebitPortReview} from './mike-github-claim-port.review.mjs';
import {makeFreshStorageReview} from './mike-github-fresh-storage.review.mjs';
function crc32(buf){let crc=0xffffffff;for(const b of buf){crc^=b;for(let i=0;i<8;i++)crc=(crc>>>1)^((crc&1)?0xedb88320:0)}return (crc^0xffffffff)>>>0}
function chunk(type,data){const x=Buffer.concat([Buffer.from(type),data]);const n=Buffer.alloc(4),c=Buffer.alloc(4);n.writeUInt32BE(data.length);c.writeUInt32BE(crc32(x));return Buffer.concat([n,x,c])}
function png(){const h=Buffer.alloc(13);h.writeUInt32BE(390,0);h.writeUInt32BE(1000,4);h[8]=8;h[9]=2;return Buffer.concat([Buffer.from([137,80,78,71,13,10,26,10]),chunk('IHDR',h),chunk('IDAT',deflateSync(Buffer.alloc((390*3+1)*1000))),chunk('IEND',Buffer.alloc(0))])}
const img=png(),sha256=createHash('sha256').update(img).digest('hex'),h=n=>String(n).repeat(64);
function fixture({admitted=true,verifyToken=()=>({jti:'fixture-token-1234',runId:'123',attempt:'1',checkRunId:'456'}),token='fixture'}={}){
 const events=[];let stored;
 const permit={mode:'disposable-fixture-only',assignment:'8019',engine:'github-chromium',additionalSpendCents:0,productionAllowed:false,customerDataAccess:false,grantDigest:h(1),manifestDigest:h(2),releaseDigest:h(3),proofDigest:h(4),operationDigest:h(5),runNonce:h(6),sha256,commit:'5881856e33b53e849c36d0ba1b9c598ed49f4388',phase:'before',version:'11111111-1111-1111-1111-111111111111',width:390,slot:1,runId:'123',checkRunId:'456',length:img.length,budget:[1000,img.length,2,1,0,img.length,1000]};
 const key='review-fresh/'+permit.runNonce+'/before/'+permit.commit+'/'+permit.version+'/390.png';
 const storage=makeFreshStorageReview({mode:'disposable-fixture-only',origin:'https://storage-fixture.invalid',bucket:'private-fixture',key,length:img.length,digest:sha256,verifyAuthorization:async()=>true,writeAuthenticated:async(url,opt)=>{events.push('write');stored=Buffer.from(opt.body);return {url,redirected:false,ok:true,status:201}},readAuthenticated:async(url)=>({url,redirected:false,ok:true,status:200,headers:new Headers({'content-type':'image/png','content-length':String(stored.length)}),body:new Response(stored).body})});
 const claimAndDebit=makeClaimDebitPortReview({mode:'disposable-fixture-only',transaction:async cb=>cb(async()=>{events.push('atomic claim/debit');return [{login:'mike_github_intake_fixture',effective:'mike_github_intake_fixture',admitted}]})});
 const intake=makeGithubEvidenceIntakeReview({permit,verifyToken,verifyPermit:async()=>true,claimAndDebit,observeDebit:async()=>{events.push('observe');return {}},auditDebit:async()=>({status:'persistent-debit-observed',hold:true,retry:false,executionAuthorized:false,terminalProof:false}),putIfAbsent:storage.putIfAbsent});
 const input={token,contentType:'image/png',contentLength:img.length,body:(async function*(){events.push('stream');yield img})()};
 return {intake,input,events,storage};
}
test('compose typed atomic RPC and private transport with full synthetic PNG',async()=>{const f=fixture();const result=await f.intake(f.input);assert.equal(result.state,'awaiting_independent_readback');assert.equal(result.executionAuthorized,false);assert.deepEqual(f.events,['atomic claim/debit','observe','stream','write']);assert.equal((await f.storage.readback()).status,'fixture-bytes-match');assert.equal((await f.intake(f.input)).state,'held_for_reconciliation')});
test('negative atomic claim prevents all downstream effects',async()=>{const f=fixture({admitted:false});assert.equal((await f.intake(f.input)).state,'held_for_reconciliation');assert.deepEqual(f.events,['atomic claim/debit'])});

test('signed workload token reaches exact fixed claim/debit and private byte receiver, forged token denied',async()=>{
 const {makeVerifier,keyPin,jwksUri}=await import('./mike-github-workload-identity.review.mjs');
 const {generateKeyPairSync,sign}=await import('node:crypto');
 const {privateKey,publicKey}=generateKeyPairSync('rsa',{modulusLength:2048}),now=2000000000;
 const jwk={...publicKey.export({format:'jwk'}),alg:'RS256',use:'sig',kid:'fixture'};
 const claims={iss:'https://token.actions.githubusercontent.com',aud:'urn:fixture',sub:'fixture:protected',repository:'example/review',repository_id:'123',repository_owner_id:'321',repository_visibility:'public',ref:'refs/heads/fixture',sha:'a'.repeat(40),workflow_ref:'example/review/.github/workflows/fixture.yml@refs/heads/fixture',workflow_sha:'b'.repeat(40),environment:'fixture',environment_node_id:'fixture-node',actor_id:'321',ref_protected:'true',event_name:'workflow_dispatch',runner_environment:'github-hosted',run_id:'123',run_attempt:'1',check_run_id:'456'};
 const verifyToken=makeVerifier({policy:{mode:'disposable-fixture-only',claims,keyPins:{fixture:keyPin(jwk)}},jwks:{keys:[jwk]},sourceUri:jwksUri,now:()=>now});
 const left=Buffer.from(JSON.stringify({alg:'RS256',kid:'fixture'})).toString('base64url')+'.'+Buffer.from(JSON.stringify({...claims,jti:'fixture-jti-000001',iat:now-5,nbf:now-5,exp:now+60})).toString('base64url');
 const token=left+'.'+sign('RSA-SHA256',Buffer.from(left),privateKey).toString('base64url');
 const f=fixture({verifyToken,token});assert.equal((await f.intake(f.input)).state,'awaiting_independent_readback');assert.deepEqual(f.events,['atomic claim/debit','observe','stream','write']);
 const g=fixture({verifyToken,token:left+'.'+Buffer.alloc(256).toString('base64url')});assert.equal((await g.intake(g.input)).state,'denied');assert.deepEqual(g.events,[]);
});
