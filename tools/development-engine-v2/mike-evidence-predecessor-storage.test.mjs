import test from 'node:test';
import assert from 'node:assert/strict';
import {makeMikePredecessorStorage} from './mike-evidence-predecessor-storage.mjs';
const id='12345678-1234-1234-1234-123456789abc';
const env={ALPHA_V2_MIKE_EVIDENCE_ENABLED:'1',MIKE_EVIDENCE_SUPABASE_KEY:'sb_publishable_test',MIKE_EVIDENCE_SUPABASE_EMAIL:'test@example.invalid',MIKE_EVIDENCE_SUPABASE_PASSWORD:'test',MIKE_EVIDENCE_SUPABASE_USER_ID:id};
test('disabled and unrelated paths never authenticate',async()=>{
 let calls=0;
 const client=()=>{calls++;throw Error('unexpected');};
 assert.throws(()=>makeMikePredecessorStorage({},client),/disabled/);
 const storage=makeMikePredecessorStorage(env,client);
 await assert.rejects(storage.get('alpha-v2/private-evidence/8020/receipt.json'),/denied/);
 assert.equal(calls,0);
 assert.equal(storage.put,undefined);
});
test('only predecessor receipt is downloaded',async()=>{
 const receipt=new Blob(['{"assignmentId":"8019"}']);
 const storage=makeMikePredecessorStorage(env,()=>({
 auth:{signInWithPassword:async()=>({data:{user:{id},session:{access_token:'test'}}})},
 storage:{from(name){assert.equal(name,'alpha-v2-mike-evidence');return {
 download:async path=>{assert.equal(path,'receipt.json');return {data:receipt};},
 upload:async()=>{throw Error('unexpected upload');}
 };}}
 }));
 assert.deepEqual(await (await storage.get('alpha-v2/private-evidence/8019/receipt.json')).json(),{assignmentId:'8019'});
});
