import test from 'node:test';
import assert from 'node:assert/strict';
import {composeMikeCloudflareRecovery} from './mike-recovery-compose.review.mjs';
const grantDigest='a'.repeat(64), instanceId='alpha-v2-recovery-8019-'+grantDigest;
const input={assignmentId:'8019',originalInstance:'original',originalManifest:'b'.repeat(64),grantDigest};
const env={ALPHA_V2_MIKE_EVIDENCE_ENABLED:'1',MIKE_EVIDENCE_REGISTRAR_DB:{connectionString:'registrar'},MIKE_EVIDENCE_FINISHER_DB:{connectionString:'finisher'}};
function fixture({deny=false,lose=false}={}) {
 let created=0, confirmed=0, claimed=0, found=false, used=false;
 const postgres=()=>{const sql=async(strings)=>{
 const q=strings.join('');
 if(q.includes('current_user'))return [{login:'alpha_v2_mike_registrar_hd',can_register:true,can_finish:false,can_mutate_tables:false}];
 if(q.includes('claim_mike_recovery')){claimed++;return [{result:{assignmentId:'8019',instanceId,state:'claimed'}}];}
 if(q.includes('consume_mike_launch_intent'))return [{result:{acquired:!used&&(used=true),instanceId,grantDigest}}];
 if(q.includes('confirm_mike_recovery')){confirmed++;return [{result:{assignmentId:'8019',instanceId,state:'launched'}}];}
 throw Error('Unexpected query');
 };sql.end=async()=>{};return sql;};
 const fetchAuthenticated=async(url,opts)=>{
 if(opts.method==='POST'){created++;found=true;if(lose)throw Error('Lost response');return {ok:true,json:async()=>({success:true})};}
 return found?{ok:true,json:async()=>({success:true,result:{params:{assignmentId:'8019',grantDigest}}})}:{ok:false,status:404,json:async()=>({errors:[{code:10400}]})};
 };
 const deps={postgres,accountId:'c'.repeat(32),fetchAuthenticated,verifyAuthorization:async()=>{if(deny)throw Error('Denied');}};
 return {deps,counts:()=>({created,confirmed,claimed})};
}
test('disabled execution fails closed',()=>{const f=fixture();assert.throws(()=>composeMikeCloudflareRecovery({...env,ALPHA_V2_MIKE_EVIDENCE_ENABLED:'0'},f.deps),/disabled/);});
test('authorization failure prevents database and provider operations',async()=>{const f=fixture({deny:true});await assert.rejects(composeMikeCloudflareRecovery(env,f.deps)(input),/Denied/);assert.deepEqual(f.counts(),{created:0,confirmed:0,claimed:0});});
test('lost create response reconciles without duplicate creation',async()=>{const f=fixture({lose:true});const run=composeMikeCloudflareRecovery(env,f.deps);assert.equal((await run(input)).state,'launched');assert.equal((await run(input)).state,'launched');assert.deepEqual(f.counts(),{created:1,confirmed:2,claimed:2});});

test('completed claim replay is blocked when persisted receipt cannot be read',async()=>{
 const f=fixture();let confirms=0,creates=0;
 const postgres=()=>{
  const sql=async(strings)=>{
   const q=strings.join('');
   if(q.includes('current_user'))return [{login:'alpha_v2_mike_registrar_hd',can_register:true,can_finish:false,can_mutate_tables:false}];
   if(q.includes('claim_mike_recovery'))return [{result:{assignmentId:'8019',instanceId,state:'completed'}}];
   throw Error('completed receipt lookup unavailable');
  };sql.end=async()=>{};return sql;
 };
 const fn=composeMikeCloudflareRecovery(env,{...f.deps,postgres,fetchAuthenticated:async()=>{creates++;throw Error('should not create')}});
 await assert.rejects(fn(input),/capability mismatch|completed receipt lookup unavailable/);
 assert.equal(creates,0);assert.equal(confirms,0);
});
