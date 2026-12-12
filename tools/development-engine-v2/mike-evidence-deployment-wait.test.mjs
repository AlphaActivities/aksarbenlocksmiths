import test from 'node:test';
import assert from 'node:assert/strict';
import {runMikeEvidenceWorkflow} from './overnight-8019-workflow.mjs';
import {makeMikeStagingConfirmation} from './mike-evidence-staging-promotion.mjs';
const assignmentId='8019', candidateSha='b'.repeat(40), manifestDigest='c'.repeat(64);
const before={commit:'a'.repeat(40),version:'12345678-1234-4321-1234-123456789abc'};
const plan={assignmentId,manifestDigest,client:'mike',productionAllowed:false,customerDataAccess:false,additionalSpendCents:0,before,candidateSha,browserRunId:11};
const version='22345678-1234-4321-1234-123456789abc';
const deployed={verified:true,candidateSha,commit:candidateSha,version,stagingRunId:12};
const promotion={operationKey:`${assignmentId}:${manifestDigest}`,baseCommit:before.commit,candidateSha,commit:candidateSha};
const digest='d'.repeat(64);
function inputs({alwaysPending=false,writeError=false}={}) {
  const trace=[];
  const step={do:async (_name,opts,cb)=>{if(cb) assert.ok(opts.retries.delay); return (cb??opts)();},sleep:async (_name,duration)=>{assert.equal(duration,'20 seconds');trace.push('wait');}};
  const ports={step,loadAuthorizedPlan:async()=>plan,evidence:Object.assign(async a=>{
    trace.push('after');assert.equal(a.after.version,version);return {receipt:{verified:true},visualEvidenceDigest:digest};
  },{captureBefore:async()=>trace.push('before')}),
    promote:async()=>{trace.push('write');if(writeError)throw Error('ambiguous');return promotion;},
    confirmDeployment:async(p,w)=>{
      trace.push('read');assert.equal(p,plan);assert.equal(w,promotion);
      return !alwaysPending&&trace.filter(x=>x==='read').length===3 ? deployed:null;
    },
    complete:async()=>{trace.push('complete');return {assignmentId,status:'verified',visualEvidenceDigest:digest};}
  };
  return {trace,ports};
}
test('the workflow waits for independently verified deployment without another write',async()=>{
 const {trace,ports}=inputs();
 await runMikeEvidenceWorkflow(ports,assignmentId);
 assert.deepEqual(trace,['before','write','read','wait','read','wait','read','after','complete']);
});
test('a still pending deployment is bounded and never records screenshots or completion',async()=>{
 const {trace,ports}=inputs({alwaysPending:true});
 await assert.rejects(runMikeEvidenceWorkflow(ports,assignmentId),/staging promotion evidence missing/);
 assert.equal(trace.filter(x=>x==='read').length,13);
 assert.equal(trace.filter(x=>x==='write').length,1);
 assert.equal(trace.includes('after'),false);assert.equal(trace.includes('complete'),false);
});
test('ambiguous promotion never proceeds into polling or repeats the write',async()=>{
 const {trace,ports}=inputs({writeError:true});
 await assert.rejects(runMikeEvidenceWorkflow(ports,assignmentId),/ambiguous/);
 assert.deepEqual(trace,['before','write']);
});
test('only the exact signed candidate can become the confirmed deployment',async()=>{
 const valid=makeMikeStagingConfirmation({readDeployment:async()=>deployed});
 assert.deepEqual(await valid(plan,promotion),deployed);
 await assert.rejects(valid(plan,{...promotion,commit:'a'.repeat(40)}),/receipt differs/);
 const pending=makeMikeStagingConfirmation({readDeployment:async()=>null});
 assert.equal(await pending(plan,promotion),null);
});

test('each real viewport is checkpointed in its own step with free-plan pacing',async()=>{
 const event=[], options=[];
 const step={do:async (name,opts,cb)=>{options.push(name);return (cb??opts)();},
  sleep:async (_name,duration)=>{assert.equal(duration,'20 seconds');event.push('sleep');}};
 const captureBefore=async (_rev,w)=>{event.push('before-'+w);};
 const captureAfter=async (_req,w)=>{event.push('after-'+w);return {viewport:w,sha256:digest};};
 const e=Object.assign(async req=>{
  event.push('combine');assert.deepEqual(req.afterCheckpoints.map(x=>x.viewport),[390,820,1440]);
  return {receipt:{verified:true},visualEvidenceDigest:digest};
 },{captureBefore:async()=>assert.fail('all-viewports baseline overload'),captureBeforeViewport:captureBefore,captureAfterViewport:captureAfter});
 await runMikeEvidenceWorkflow({step,loadAuthorizedPlan:async()=>plan,evidence:e,promote:async()=>{event.push('promote');return promotion;},
 confirmDeployment:async()=>deployed,complete:async()=>({assignmentId,status:'verified',visualEvidenceDigest:digest})},assignmentId);
 assert.deepEqual(event,['before-390','sleep','before-820','sleep','before-1440','promote','sleep','after-390','sleep','after-820','sleep','after-1440','combine']);
 assert.equal(options.filter(x=>x.includes('retain before viewport')||x.includes('retain after viewport')).length,6);
});
