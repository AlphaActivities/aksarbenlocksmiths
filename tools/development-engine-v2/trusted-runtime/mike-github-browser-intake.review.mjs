// Same hosted job, after independently observed browser container closure.
// Actual synthetic browser bytes -> signed fixture identity -> real restricted
// PostgreSQL debit -> ephemeral PG byte storage RLS -> independent readback.
// No real Github OIDC, Supabase API, deployment asset or execution authority.
import postgres from 'postgres';
import {readFile,stat} from 'node:fs/promises';
import {createHash,generateKeyPairSync,sign} from 'node:crypto';
import {makeClaimDebitPortReview} from '../mike-github-claim-port.review.mjs';
import {makeGithubEvidenceIntakeReview} from '../mike-github-evidence-intake.review.mjs';
import {makeFreshStorageReview} from '../mike-github-fresh-storage.review.mjs';
import {makeVerifier,keyPin,jwksUri} from '../mike-github-workload-identity.review.mjs';
import {makeActualLedgerAudit,makeActualLedgerObserver} from '../mike-real-ledger-observation.review.mjs';
import {decodeMikePngPixels} from '../mike-png-pixels.review.mjs';
const need=x=>{if(!x)throw Error('browser intake fixture held')};
const sha=b=>createHash('sha256').update(b).digest('hex');
const h=x=>x.repeat(64);
const P='engine_v2_mike_pilot_review',C='engine_v2_mike_github_claim_fixture';
const mode='disposable-fixture-only',commit='5881856e33b53e849c36d0ba1b9c598ed49f4388',version='11111111-1111-1111-1111-111111111111';
const budget=[1000000,700000,8,1,0,1400000,1000]; // fixture planning caps, not measured live usage
need(process.env.MIKE_DISPOSABLE_CHROMIUM==='yes'&&process.env.MIKE_BROWSER_INTAKE==='yes'&&process.argv.length===3);
const source=process.argv[2];
need((await stat(source)).size<=2097152);
const log=await readFile(source,'utf8');
const lines=log.split('\n').filter(l=>l.startsWith('SYNTHETIC-FIRST-PNG '));
need(lines.length===1&&/^SYNTHETIC-FIRST-PNG [A-Za-z0-9+/]+={0,2}$/.test(lines[0]));
const b64=lines[0].slice('SYNTHETIC-FIRST-PNG '.length),img=Buffer.from(b64,'base64');
need(img.toString('base64')===b64&&img.length>=57&&img.length<=700000);
const px=await decodeMikePngPixels(img);need(px.decoded&&px.complete&&px.width===390&&px.height===1000);
const permit={mode,assignment:'8019',engine:'github-chromium',additionalSpendCents:0,productionAllowed:false,customerDataAccess:false,grantDigest:h('a'),manifestDigest:h('b'),releaseDigest:h('e'),proofDigest:sha(log),operationDigest:h('c'),runNonce:h('f'),sha256:sha(img),commit,phase:'before',version,width:390,slot:1,runId:'123',checkRunId:'456',length:img.length,budget};
const key='review-fresh/'+permit.runNonce+'/before/'+commit+'/'+version+'/390.png';
const conn=(username,password)=>postgres({host:'localhost',port:5432,database:'postgres',username,password,max:1,ssl:false,prepare:false,connect_timeout:5});
const admin=conn('postgres','fixture'),intakeDb=conn('mike_github_intake_fixture','disposable-github-intake-only'),obs=conn('mike_real_ledger_observer_fixture','disposable-ledger-observer-only'),writer=conn('mike_browser_writer_fixture','disposable-browser-writer-only'),reader=conn('mike_browser_reader_fixture','disposable-browser-reader-only');
let stage='seed';
try{
 need((await admin.unsafe("SELECT current_setting('server_version_num') AS v"))[0].v.startsWith('17'));
 need((await admin.unsafe('SELECT count(*)::int AS n FROM '+P+'.debit'))[0].n===0);
 await admin.begin(async tx=>{
  await tx.unsafe('INSERT INTO '+P+'.operation VALUES (1,\'github_browser_first\',$1,$2::text::bigint[]),(2,\'github_browser_next\',$3,$2::text::bigint[])',[permit.operationDigest,'{'+budget.join(',')+'}',h('d')]);
  await tx.unsafe('UPDATE '+P+'.pilot SET enabled=true,grant_digest=$1,manifest_digest=$2,scope_digest=$3,risk_digest=$4,enforcement_digest=$5,expires_at=clock_timestamp()+interval \'5 minutes\',budget=$6::text::bigint[]',[permit.grantDigest,permit.manifestDigest,h('1'),h('2'),h('3'),'{'+budget.map(x=>x*2).join(',')+'}']);
  await tx.unsafe('INSERT INTO '+C+'.slot_plan VALUES (1,$1,$2,$3,$4,$5,$6,$7,clock_timestamp()+interval \'5 minutes\',false),(2,$1,$2,$8,$4,$5,$6,\'457\',clock_timestamp()+interval \'5 minutes\',false)',[permit.grantDigest,permit.manifestDigest,permit.operationDigest,permit.releaseDigest,permit.runNonce,permit.runId,permit.checkRunId,h('d')]);
  await tx.unsafe('INSERT INTO '+C+'.storage_scope VALUES (1,$1,\'11111111-1111-1111-1111-111111111111\',\'22222222-2222-2222-2222-222222222222\',clock_timestamp()+interval \'5 minutes\',false),(2,$2,\'11111111-1111-1111-1111-111111111111\',\'22222222-2222-2222-2222-222222222222\',clock_timestamp()+interval \'5 minutes\',false)',[key,key.replace('390.png','820.png')]);
 });
 const readOnly=(q,args)=>obs.begin('read only',async tx=>Array.from(await tx.unsafe(q,args),r=>({...r})));
 const verifyPermit=async()=>{const r=await readOnly('SELECT '+C+'.observe_permit($1,$2,$3::integer,$4,$5,$6,$7,$8) AS ok',[permit.grantDigest,permit.manifestDigest,permit.slot,permit.operationDigest,permit.releaseDigest,permit.runNonce,permit.runId,permit.checkRunId]);return r.length===1&&r[0].ok===true};
 const ed=await crypto.subtle.generateKey('Ed25519',true,['sign','verify']);
 const cfg={mode,publicKeyHex:Buffer.from(await crypto.subtle.exportKey('raw',ed.publicKey)).toString('hex')};
 const observeDebit=await makeActualLedgerObserver({...cfg,readOnlyTransaction:readOnly,sign:async b=>Buffer.from(await crypto.subtle.sign('Ed25519',ed.privateKey,b)).toString('hex')});
 const auditDebit=await makeActualLedgerAudit(cfg);
 const claimAndDebit=makeClaimDebitPortReview({mode,transaction:cb=>intakeDb.begin(async tx=>cb(async(q,a)=>Array.from(await tx.unsafe(q,a),r=>({...r}))))});
 const {privateKey,publicKey}=generateKeyPairSync('rsa',{modulusLength:2048});
 const jwk={...publicKey.export({format:'jwk'}),alg:'RS256',use:'sig',kid:'disposable'};
 const claims={iss:'https://token.actions.githubusercontent.com',aud:'urn:synthetic-review',sub:'fixture:protected',repository:'example/review',repository_id:'123',repository_owner_id:'321',repository_visibility:'public',ref:'refs/heads/fixture',sha:'a'.repeat(40),workflow_ref:'example/review/.github/workflows/fixture.yml@refs/heads/fixture',workflow_sha:'b'.repeat(40),environment:'fixture',environment_node_id:'fixture-node',actor_id:'321',ref_protected:'true',event_name:'workflow_dispatch',runner_environment:'github-hosted',run_id:permit.runId,run_attempt:'1',check_run_id:permit.checkRunId};
 const verifyToken=makeVerifier({policy:{mode,claims,keyPins:{disposable:keyPin(jwk)}},jwks:{keys:[jwk]},sourceUri:jwksUri});
 const now=Math.floor(Date.now()/1000);
 const left=Buffer.from(JSON.stringify({alg:'RS256',kid:'disposable'})).toString('base64url')+'.'+Buffer.from(JSON.stringify({...claims,jti:'disposable-browser-token-1',iat:now-1,nbf:now-1,exp:now+120})).toString('base64url');
 const token=left+'.'+sign('RSA-SHA256',Buffer.from(left),privateKey).toString('base64url');
 let readPx,streamed=false;
 const readRow=async(db,k)=>db.begin('read only',async tx=>{
  const rows=await tx.unsafe('SELECT payload FROM storage.objects WHERE bucket_id=$1 AND name=$2',['private-fixture',k]);
  return rows.length===1?Buffer.from(rows[0].payload):null;
 });
 const storage=makeFreshStorageReview({mode,origin:'https://storage-fixture.invalid',bucket:'private-fixture',key,length:img.length,digest:permit.sha256,verifyAuthorization:verifyPermit,
  writeAuthenticated:async(url,opt)=>{
   need(opt.method==='POST'&&opt.redirect==='error'&&opt.headers['x-upsert']==='false');
   const rows=await writer.unsafe('INSERT INTO storage.objects(bucket_id,name,payload) VALUES($1,$2,$3)',['private-fixture',key,opt.body]);need(rows.count===1);
   return {url,redirected:false,ok:true,status:201};
  },
  readAuthenticated:async(url,opt)=>{
   need(opt.method==='GET'&&opt.redirect==='error');
   const data=await readRow(reader,key);need(data!==null);
   readPx=await decodeMikePngPixels(data);
   return {url,redirected:false,ok:true,status:200,headers:new Headers({'content-type':'image/png','content-length':String(data.length)}),body:new Response(data).body};
  }});
 const makeInput=t=>({token:t,contentType:'image/png',contentLength:img.length,body:(async function*(){streamed=true;yield img})()});
 const intake=makeGithubEvidenceIntakeReview({permit,verifyToken,verifyPermit,claimAndDebit,observeDebit,auditDebit,putIfAbsent:storage.putIfAbsent});
 stage='negative-identity';
 need((await intake(makeInput(left+'.'+Buffer.alloc(256).toString('base64url')))).state==='denied'&&!streamed);
 stage='claim-observe-write';
 const result=await intake(makeInput(token));need(result.state==='awaiting_independent_readback'&&streamed&&result.hold&&!result.executionAuthorized);
 stage='independent-readback';
 const read=await storage.readback();need(read.status==='fixture-bytes-match'&&read.hold&&!read.acceptedEvidence&&readPx.pixelDigest===px.pixelDigest);
 stage='durable-hold';
 need((await intake(makeInput(token))).state==='held_for_reconciliation');
 const [d]=await admin.unsafe('SELECT count(*)::int AS n FROM '+P+'.debit WHERE outcome IS NULL');need(d.n===1);
 need((await intakeDb.unsafe('SELECT '+C+'.claim_and_debit(2,$1,$2,$3,$4,$5,$6,$7,$8) AS ok',[permit.grantDigest,permit.manifestDigest,h('d'),permit.releaseDigest,permit.runNonce,permit.runId,'457',h('7')]))[0].ok===false);
 stage='storage-acl';
 need(await readRow(writer,key)===null);
 await writer.unsafe("SET fixture.request_uid='22222222-2222-2222-2222-222222222222'");
 need(await readRow(writer,key)===null);
 try{await writer.unsafe('INSERT INTO storage.objects(bucket_id,name,payload) VALUES($1,$2,$3)',['private-fixture',key,img]);throw Error('duplicate accepted')}catch(e){need(e.code==='23505')}
 try{await writer.unsafe('INSERT INTO storage.objects(bucket_id,name,payload) VALUES($1,$2,$3)',['private-fixture',key.replace('390.png','820.png'),img]);throw Error('unclaimed slot accepted')}catch(e){need(e.code==='42501')}
 await admin.unsafe('UPDATE '+C+'.storage_scope SET revoked=true WHERE slot=1');
 need(await readRow(reader,key)===null&&await verifyPermit()===false);
 console.log('PASS: actual sandbox PNG through signed fixture intake, committed seven-meter debit, independent signed DB observation, real RLS byte retention and separate readback; bytes='+img.length+'; replay, unclaimed slot, impersonation and revocation denied; durable hold retained');
}catch{console.error('HOLD: integrated browser intake stage='+stage);process.exitCode=1}
finally{await Promise.all([admin,intakeDb,obs,writer,reader].map(db=>db.end({timeout:3})))}
