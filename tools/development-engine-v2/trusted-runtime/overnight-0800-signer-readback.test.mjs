import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash,createPublicKey,verify} from 'node:crypto';
import {verifyPublishedOvernight0800,overnightSignerSources} from './overnight-0800-signer-readback.mjs';
const entry=JSON.parse(readFileSync(new URL('./overnight-0800-grant.review.json',import.meta.url),'utf8'));
const key=readFileSync(new URL('./overnight-0800-signer.public.pem',import.meta.url),'utf8');
const registered={batchId:'0800',
 manifestDigest:'940b7695ffa0d1ce3bc83b451035c8a34292b92d38e8889683dbee7309c705d7',
 approvalCommit:'bd0a41001e20133e9f1274b17ccbc6848ab29873',
 registrationVerified:true,taskCount:1,firstAssignmentId:8018,
 sourceCommit:'61a05e351c739933f35bf91bd21533b20cedf89f',
 sourceRef:'preview/cloudflare',allowedPaths:['src/admin/admin.css']};
function fakeFetch({grant=entry,ledger={version:1,revokedIds:[]},status=200}={}){
 const urls=[];
 const fetcher=async(url,opts)=>{
  urls.push(url);
  assert.equal(opts.method,'GET');
  assert.equal(opts.redirect,'manual');
  assert.equal(opts.cache,'no-store');
  if(url===overnightSignerSources.signedGrantUrl)return {status,ok:status===200,text:async()=>JSON.stringify(grant)};
  if(url===overnightSignerSources.revocationsUrl)return {status,ok:status===200,text:async()=>JSON.stringify(ledger)};
  throw Error('Unexpected signer URL');
 };
 return {fetcher,urls};
}
test('actual artifact signing key and independent published grant are mathematically valid',()=>{
 const pub=createPublicKey(key);
 const fingerprint=createHash('sha256').update(pub.export({type:'spki',format:'der'})).digest('hex');
 assert.equal(fingerprint,'5bfdd281d8f1eefb0431ac10db3c0a27ffaaa991bf20853a0e62ecae179865aa');
 assert(verify(null,Buffer.from(JSON.stringify(['alpha-v2-overnight',3,entry.grant])),
  pub,Buffer.from(entry.signature,'base64')));
 assert.deepEqual(entry.grant.allowedPaths,['src/admin/admin.css']);
 assert.deepEqual(entry.grant.allowedModes,['approved-edits']);
 assert.equal(entry.grant.maxTasks,1);
 assert.equal(entry.grant.firstAssignmentId,8018);
 assert.equal(entry.grant.rules.additionalSpend,0);
 assert.equal(entry.grant.rules.productionAllowed,false);
});
test('real signed artifact and fresh revocation ledger verify exact dormant registered 8018',async()=>{
 const f=fakeFetch();
 const result=await verifyPublishedOvernight0800({registered,fetcher:f.fetcher,
  readClock:()=>Date.parse('2026-12-08T06:45:00Z')});
 assert.equal(result.verified,true);
 assert.equal(result.batchId,'0800');
 assert.equal(result.manifestDigest,registered.manifestDigest);
 assert.equal(result.taskCount,1);
 assert.equal(result.firstAssignmentId,8018);
 assert.equal(result.productionAllowed,false);
 assert.equal(result.additionalSpend,0);
 assert.equal(result.windowEnd,Date.parse('2026-12-08T20:00:00Z'));
 assert.deepEqual(new Set(f.urls),new Set([
  overnightSignerSources.signedGrantUrl,overnightSignerSources.revocationsUrl]));
});
test('fresh revocation and modified signature block the actual signed grant',async()=>{
 for(const f of [
  fakeFetch({ledger:{version:1,revokedIds:['mike-overnight-0800']}}),
  fakeFetch({grant:{...entry,signature:'A'.repeat(88)}}),
  fakeFetch({status:403}),fakeFetch({status:302})
 ]){
  await assert.rejects(verifyPublishedOvernight0800({registered,fetcher:f.fetcher,
   readClock:()=>Date.parse('2026-12-08T06:45:00Z')}));
 }
});
test('window ending, early start, wrong signer commit, or wrong source fail closed',async()=>{
 for(const instant of ['2026-12-08T05:59:59Z','2026-12-08T20:00:00Z','2026-12-10T05:41:00Z']){
  await assert.rejects(verifyPublishedOvernight0800({registered,
   fetcher:fakeFetch().fetcher,readClock:()=>Date.parse(instant)}),
   /Independent overnight grant/);
 }
 let calls=0;
 await assert.rejects(verifyPublishedOvernight0800({
  registered:{...registered,approvalCommit:'a'.repeat(40)},
  fetcher:async()=>{calls++;throw Error('Unexpected fetch')}}),
 /Unapproved overnight signer registration/);
 assert.equal(calls,0);
 await assert.rejects(verifyPublishedOvernight0800({
  registered:{...registered,sourceCommit:'a'.repeat(40)},
  fetcher:fakeFetch().fetcher,readClock:()=>Date.parse('2026-12-08T06:45:00Z')}),
  /Independent overnight grant/);
});
