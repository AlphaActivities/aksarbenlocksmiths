import test from 'node:test';
import assert from 'node:assert/strict';
import {generateKeyPairSync} from 'node:crypto';
import {makeMikeAuthenticatedEvidence} from './mike-evidence-installation.mjs';
const {privateKey}=generateKeyPairSync('rsa',{modulusLength:2048});
const env={GITHUB_APP_ID:'1',MIKE_EVIDENCE_GITHUB_APP_ID:'2',MIKE_EVIDENCE_GITHUB_INSTALLATION_ID:'3',MIKE_EVIDENCE_GITHUB_PRIVATE_KEY:privateKey.export({type:'pkcs8',format:'pem'})};
const now=Date.parse('2026-12-11T12:00:00Z');
const path='/repos/AlphaActivities/aksarbenlocksmiths/actions/runs/123';
function fixture({wrongRepo=false,failRead=false,write=false}={}){
 const calls=[];
 const permissions={actions:write?'write':'read',statuses:'read',metadata:'read'};
 const fetcher=async(url,options)=>{
  const p=new URL(url).pathname; calls.push([p,options.method]);
  assert.equal(options.redirect,'error');
  if(p==='/app/installations/3')return Response.json({app_id:2,account:{id:208182325},repository_selection:'selected',permissions});
  if(p.endsWith('/access_tokens')){assert.deepEqual(JSON.parse(options.body),{repository_ids:[1031468590],permissions:{actions:'read',statuses:'read'}});return Response.json({token:'synthetic-test-token',expires_at:new Date(now+3600000).toISOString(),permissions});}
  if(p==='/installation/repositories')return Response.json({total_count:1,repositories:[{id:wrongRepo?1:1031468590}]});
  if(p==='/installation/token')return new Response(null,{status:204});
  if(p===path)return Response.json({id:123},{status:failRead?500:200});
  throw Error('Unexpected request');
 };
 return {calls,read:makeMikeAuthenticatedEvidence(env,{fetcher,clock:()=>now})};
}
test('reads scoped evidence and revokes temporary token',async()=>{const {calls,read}=fixture();assert.deepEqual(await read(path),{id:123});assert.deepEqual(calls.at(-1),['/installation/token','DELETE']);});
test('revokes token when repository identity is wrong',async()=>{const {calls,read}=fixture({wrongRepo:true});await assert.rejects(read(path));assert.deepEqual(calls.at(-1),['/installation/token','DELETE']);assert.equal(calls.some(c=>c[0]===path),false);});
test('revokes token after evidence read failure',async()=>{const {calls,read}=fixture({failRead:true});await assert.rejects(read(path));assert.deepEqual(calls.at(-1),['/installation/token','DELETE']);});
test('rejects write permissions before minting',async()=>{const {calls,read}=fixture({write:true});await assert.rejects(read(path));assert.equal(calls.length,1);});
test('rejects unrelated paths without network access',async()=>{const {calls,read}=fixture();await assert.rejects(read('/repos/other/repo/actions/runs/123'));assert.equal(calls.length,0);});
test('rejects reuse of deployment app',()=>assert.throws(()=>makeMikeAuthenticatedEvidence({...env,GITHUB_APP_ID:'2'})));
