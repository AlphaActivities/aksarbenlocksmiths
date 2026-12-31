import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash,generateKeyPairSync,sign} from 'node:crypto';
import {deflateSync} from 'node:zlib';
import {plan} from './mike-github-route-fixture.review.mjs';
import {bindGithubStorageRouteReview,makeGithubStorageRequestReview,makeGithubStorageScopeReview} from './mike-github-storage-route-binding.review.mjs';
import {makeSupabaseFreshStorageProviderReview} from './mike-github-supabase-provider.review.mjs';
import {makeProtectedOperationBrokerReview} from './protected-runner/mike-protected-operation-broker.review.mjs';
import {makeHostOidcClientReview} from './protected-runner/host-oidc-client.review.mjs';
import {makeVerifier,keyPin,jwksUri} from './mike-github-workload-identity.review.mjs';
const h=x=>x.repeat(64),sha=x=>createHash('sha256').update(x).digest('hex'),json=x=>sha(JSON.stringify(x));
const pl=plan(),p=JSON.parse(pl.canonical);
function crc32(buf){let c=0xffffffff;for(const b of buf){c^=b;for(let i=0;i<8;i++)c=(c>>>1)^((c&1)?0xedb88320:0)}return (c^0xffffffff)>>>0}
function chunk(type,data){const b=Buffer.concat([Buffer.from(type),data]),n=Buffer.alloc(4),c=Buffer.alloc(4);n.writeUInt32BE(data.length);c.writeUInt32BE(crc32(b));return Buffer.concat([n,b,c])}
function png(width){const ihdr=Buffer.alloc(13);ihdr.writeUInt32BE(width,0);ihdr.writeUInt32BE(1000,4);ihdr[8]=8;ihdr[9]=2;return Buffer.concat([Buffer.from([137,80,78,71,13,10,26,10]),chunk('IHDR',ihdr),chunk('IDAT',deflateSync(Buffer.alloc((width*3+1)*1000))),chunk('IEND',Buffer.alloc(0))])}
function capture(phase,width){const r=p.releases[phase],op=p.ops.find(x=>x.phase===phase&&x.kind==='capture-phase'),bytes=png(width);return {bytes,proof:{planDigest:pl.digest,captureOperationDigest:op.digest,captureLedgerSlot:op.slot,phase,width,height:1000,version:r.version,commit:r.commit,releaseDigest:r.releaseDigest,manifestDigest:r.manifestDigest,sha256:sha(bytes),length:bytes.length,proofDigest:h('f')}}}
test('all six semantic slots bind to twelve distinct canonical ledger operations and reject wrong capture',async()=>{
 const slots=[],digests=[];
 for(const phase of ['before','after'])for(const width of [390,820,1440]){
  const {proof}=capture(phase,width),x=await bindGithubStorageRouteReview({plan:pl,phase,width,capture:proof,verifyCapture:async()=>true});
  assert.equal(x.permit.width,width);assert.equal(x.operations[0].descriptor.key,x.operations[1].descriptor.key);
  slots.push(...x.operations.map(o=>o.descriptor.ledgerSlot));digests.push(...x.operations.map(o=>o.digest));
  await assert.rejects(bindGithubStorageRouteReview({plan:pl,phase,width,capture:{...proof,captureOperationDigest:h('0')},verifyCapture:async()=>true}));
  await assert.rejects(bindGithubStorageRouteReview({plan:pl,phase,width,capture:proof,verifyCapture:async()=>false}));
 }
 assert.equal(new Set(slots).size,12);assert.equal(new Set(digests).size,12);
});
const {privateKey,publicKey}=generateKeyPairSync('rsa',{modulusLength:2048});
const jwk={...publicKey.export({format:'jwk'}),kid:'fixture-key',alg:'RS256',use:'sig'};
const t=Math.floor(Date.now()/1000);
function token(claims,jti){const enc=x=>Buffer.from(JSON.stringify(x)).toString('base64url');const body=enc({alg:'RS256',typ:'JWT',kid:jwk.kid})+'.'+enc({...claims,iat:t,nbf:t,exp:t+120,jti,ref_type:'branch'});return body+'.'+sign('RSA-SHA256',Buffer.from(body),privateKey).toString('base64url')}
function response(url,data,code=200){const res=new Response(JSON.stringify(data),{status:code,headers:{'content-type':'application/json'}});return {url,redirected:false,status:code,ok:code===200,headers:res.headers,body:res.body}}
async function integration({wrongRef=false,wrongLease=false}={}){
 const {bytes,proof}=capture('before',390),x=await bindGithubStorageRouteReview({plan:pl,phase:'before',width:390,capture:proof,verifyCapture:async()=>true});
 const repo='AlphaActivities/alpha-v2-mike-protected-runner',path='.github/workflows/mike-github-private-capture.yml';
 const policy={mode:'disposable-fixture-only',repository:repo,repositoryId:'101',ownerId:'208182325',actorId:'208182325',workflowId:'4',workflowPath:path,workflowRef:repo+'/'+path+'@refs/heads/main',workflowSha:'a'.repeat(40),sourceSha:'a'.repeat(40),ref:'refs/heads/main',environment:'alpha-v2-mike-private-capture',environmentId:'5',environmentNodeId:'env-fixture',visibility:'public',subject:'fixture-only-customized-sub',jobName:'protected-capture',runId:'6',checkRunId:'7',jobId:'8',runNonce:p.nonce,grantDigest:p.grantDigest,manifestDigest:x.permit.manifestDigest,releaseDigest:x.permit.releaseDigest,approvalDigest:h('a'),dispatchDigest:h('b'),operations:x.operations.map(({digest,kind,descriptorDigest})=>({digest,kind,descriptorDigest}))};
 const github={repository:repo,repositoryId:'101',ownerId:'208182325',visibility:'public',workflowId:'4',workflowPath:path,workflowSha:policy.workflowSha,headSha:policy.sourceSha,ref:policy.ref,refType:wrongRef?'tag':'branch',refProtected:true,event:'workflow_dispatch',actorId:policy.actorId,triggeringActorId:policy.actorId,runId:'6',runAttempt:'1',runStatus:'in_progress',jobId:'8',jobName:policy.jobName,jobStatus:'in_progress',jobRunId:'6',jobHeadSha:policy.sourceSha,runnerHosted:true,checkRunUrl:'https://api.github.com/repos/'+repo+'/check-runs/7',checkRunId:'7',checkRunHeadSha:policy.sourceSha,checkRunRunBindingVerified:true,environment:policy.environment,environmentId:'5',environmentNodeId:'env-fixture',environmentSelectedRef:policy.ref,ownerReviewRequired:true,adminBypassAllowed:false,approvalDigest:policy.approvalDigest,approvalVerified:true,dispatchDigest:policy.dispatchDigest,observedAt:t};
 const claims=new Map(),leases=new Map(),effects=[],transport=[],seenJti=new Set();
 let retained,active=null;
 const origin='https://zkmpjxqalntloinlaxmh.supabase.co';
 const identity=(userId,name)=>({userId,readToken:async()=>name+'.fixture.signature',verifyToken:async v=>({signatureVerified:true,tokenSha256:sha(v),iss:origin+'/auth/v1',sub:userId,aud:'authenticated',role:'authenticated',exp:t+120,revoked:false})});
 const writer=identity('22222222-2222-2222-2222-222222222222','writer'),reader=identity('33333333-3333-3333-3333-333333333333','reader');
 const storage=makeSupabaseFreshStorageProviderReview({mode:'provider-contract-review-only',permit:x.permit,publishableKey:'sb_publishable_'+h('c'),writer,reader,verifyPermit:async(_p,_k,ref)=>active?.digest===ref.operationDigest,
  admitOperation:async op=>{assert.equal(op.operationDigest,active.digest);assert.equal(op.ledgerSlot,active.descriptor.ledgerSlot);const r=leases.get(op.operationDigest);assert(r?.observed&&!r.consumed);return {status:'persistent-debit-observed',hold:true,retry:false,executionAuthorized:false,requestDigest:json(op),operationDigest:op.operationDigest,ledgerSlot:op.ledgerSlot,planDigest:op.planDigest,receiptDigest:r.receipt}},
  consumeOperation:async(op,receipt)=>{const r=leases.get(op.operationDigest);assert(r?.observed&&!r.consumed&&r.receipt===receipt);r.consumed=true;return {status:'fixture-lease-consumed',requestDigest:json(op),operationDigest:wrongLease?h('0'):op.operationDigest,ledgerSlot:op.ledgerSlot,planDigest:op.planDigest,receiptDigest:receipt,executionAuthorized:false}},
  request:async(url,o)=>{assert(leases.get(active.digest)?.consumed);effects.push(o.method);if(o.method==='POST'){retained=Buffer.from(o.body);return {url,redirected:false,ok:true,status:201}}return {url,redirected:false,ok:true,status:200,headers:new Headers({'content-type':'image/png'}),body:new Response(retained).body}}
 });
 const broker=makeProtectedOperationBrokerReview({policy,now:()=>t,
  verifierFactory:expected=>{claims.set(expected.aud,expected);return makeVerifier({policy:{mode:'disposable-fixture-only',claims:expected,keyPins:{[jwk.kid]:keyPin(jwk)}},jwks:{keys:[jwk]},sourceUri:jwksUri,now:()=>t})},
  readVerifiedAuthority:async b=>({verifiedSignature:true,independentReviewVerified:true,ownerApprovalVerified:true,dispatchBindingVerified:true,executionAuthorized:true,bindingDigest:json(b),assignment:'8019',engine:'github-chromium',revoked:false,additionalSpendCents:0,productionAllowed:false,customerDataAccess:false,observedAt:t,expiresAt:t+120}),
  readVerifiedGitHub:async()=>github,
  claimAndObserveLease:async c=>{const op=x.operations.find(o=>o.digest===c.binding.operationDigest);assert(op&&op.descriptorDigest===c.binding.descriptorDigest&&!leases.has(op.digest)&&!seenJti.has(c.jtiDigest));seenJti.add(c.jtiDigest);const receipt=sha('fixture:'+op.digest);leases.set(op.digest,{receipt,observed:false,consumed:false});return {committed:true,bindingDigest:c.bindingDigest,jtiDigest:c.jtiDigest,receiptDigest:receipt,status:'fixture-lease-held',retry:false}},
  readObservedLease:async(c,r)=>{const row=leases.get(c.binding.operationDigest);assert.equal(row.receipt,r);row.observed=true;return {independentlyObserved:true,bindingDigest:c.bindingDigest,jtiDigest:c.jtiDigest,receiptDigest:r,operationKind:c.binding.operationKind,current:true,revoked:false}},
  mediateFixture:async b=>{active=x.operations.find(o=>o.digest===b.binding.operationDigest);assert.equal(active.descriptorDigest,b.binding.descriptorDigest);const out=active.kind==='storage.write'?await storage.putIfAbsent({key:storage.key,sha256:proof.sha256,createOnly:true,bytes}):await storage.readback();assert.equal(out.state,active.kind==='storage.write'?'awaiting_independent_readback':'provider_contract_bytes_match');return {fixtureOnly:true,brokerMediated:true,receiptDigest:b.receiptDigest}}
 });
 const host=makeHostOidcClientReview({mode:'protected-runner-review-only',approved:{runNonce:p.nonce,operationDigests:x.operations.map(o=>o.digest),githubRequestOrigin:'https://fixture.actions.githubusercontent.com',brokerAuthorizeUrl:'https://broker.invalid/v1/mike/8019/authorize-operation'},hostEnvironment:{ACTIONS_ID_TOKEN_REQUEST_URL:'https://fixture.actions.githubusercontent.com/token',ACTIONS_ID_TOKEN_REQUEST_TOKEN:'fixture-request-token'},observeTransportAdmission:async op=>{transport.push(op.kind);return true},
  request:async(url,o)=>{if(o.method==='GET'){const audience=new URL(url).searchParams.get('audience');return response(url,{value:token(claims.get(audience),'fixture-jti-'+(transport.length+10000))})}return response(url,await broker({token:o.headers.Authorization.slice(7),request:JSON.parse(o.body)}))}
 });
 return {host,x,leases,effects,transport,bytes,getRetained:()=>retained};
}
test('signed host OIDC fixture through broker, distinct existing lease consumption and exact provider upload/readback',async()=>{
 const f=await integration();for(const o of f.x.operations){const out=await f.host({runNonce:p.nonce,operationDigest:o.digest});assert.equal(out.state,'fixture_mediated');assert.equal(out.executionAuthorized,false);assert(!('providerToken' in out))}
 assert.deepEqual(f.effects,['POST','GET']);assert.equal(f.leases.size,2);assert([...f.leases.values()].every(l=>l.consumed));assert.deepEqual(f.getRetained(),f.bytes);
 assert.equal((await f.host({runNonce:p.nonce,operationDigest:f.x.operations[0].digest})).state,'held_for_reconciliation');assert.deepEqual(f.effects,['POST','GET']);
});
test('wrong independent ref type or cross-operation lease fails before provider HTTP',async()=>{
 for(const opts of [{wrongRef:true},{wrongLease:true}]){const f=await integration(opts),out=await f.host({runNonce:p.nonce,operationDigest:f.x.operations[0].digest});assert.notEqual(out.state,'fixture_mediated');assert.deepEqual(f.effects,[])}
});

test('dormant SQL scope matches all six exact provider descriptor digests, independent closure and distinct identity',async()=>{
 const writeId='22222222-2222-2222-2222-222222222222',readId='33333333-3333-3333-3333-333333333333';
 const scopes=[];
 for(const phase of ['before','after'])for(const width of [390,820,1440]){
  const {proof}=capture(phase,width);
  const opts={plan:pl,phase,width,capture:proof,verifyCapture:async()=>true,captureTerminal:{status:'independent-operation-success',planDigest:pl.digest,slot:proof.captureLedgerSlot,operationDigest:proof.captureOperationDigest,proofDigest:h('d')},verifyTerminal:async()=>true,writerId:writeId,readerId:readId,expiresAt:new Date(Date.now()+600000).toISOString()};
  const result=await makeGithubStorageScopeReview(opts);
  const b=await bindGithubStorageRouteReview(opts);
  const row=result.row,wd=makeGithubStorageRequestReview(b.permit,'write',writeId),rd=makeGithubStorageRequestReview(b.permit,'readback',readId);
  assert.equal(row.object_key,b.operations[0].descriptor.key);
  assert.equal(row.capture_terminal_digest,h('d'));assert.equal(row.capture_proof_digest,proof.proofDigest);
  assert.equal(row.write_request_digest,json(wd));assert.equal(row.read_request_digest,json(rd));
  assert.equal(row.read_slot,row.write_slot+1);
  assert.deepEqual(wd,{kind:'write',method:'POST',url:'https://zkmpjxqalntloinlaxmh.supabase.co/storage/v1/object/alpha-v2-mike-evidence/'+row.object_key,screenshotSlot:b.permit.slot,ledgerSlot:row.write_slot,planDigest:pl.digest,grantDigest:p.grantDigest,manifestDigest:proof.manifestDigest,releaseDigest:proof.releaseDigest,captureProofDigest:proof.proofDigest,operationDigest:row.write_operation_digest,requestBytes:proof.length,responseBytes:16384,userId:writeId});
  assert.equal(rd.kind,'readback');assert.equal(rd.method,'GET');assert.equal(rd.requestBytes,0);assert.equal(rd.responseBytes,proof.length);
  assert.equal(result.scopeDigest,json(row));assert.equal(result.executionAuthorized,false);
  scopes.push(row);
  await assert.rejects(makeGithubStorageScopeReview({...opts,readerId:writeId}));
  await assert.rejects(makeGithubStorageScopeReview({...opts,captureTerminal:{...opts.captureTerminal,slot:row.write_slot}}));
  await assert.rejects(makeGithubStorageScopeReview({...opts,verifyTerminal:async()=>false}));
  await assert.rejects(makeGithubStorageScopeReview({...opts,expiresAt:new Date(0).toISOString()}));
 }
 assert.equal(new Set(scopes.flatMap(s=>[s.write_request_digest,s.read_request_digest])).size,12);
 assert.equal(new Set(scopes.map(s=>s.object_key)).size,6);
});
