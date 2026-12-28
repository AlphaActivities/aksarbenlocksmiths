import test from 'node:test';
import assert from 'node:assert/strict';
import {describeQuickActionPlan,reviewQuickActionObservation,stagingUrl,baselineSha,candidateSha} from './mike-quick-action-plan.review.mjs';
const p=describeQuickActionPlan();
const r={slot:1,phase:'before',width:390,sha:baselineSha,debitDigest:'a'.repeat(64),priorDispatchAt:null,dispatchAt:100000,responseAt:104000,status:200,success:true,originStatus:200,finalUrl:stagingUrl,redirectCount:0,browserMsHeader:'3500',responseBytes:300000,pngDigest:'b'.repeat(64),pngWidth:390,pngHeight:844,pngBytes:220000,rectangles:[{top:100,left:10,width:370,height:80},{top:200,left:10,width:370,height:80}],formatNames:['screenshot','scrape']};
test('six proposed captures with no persistent browser and finite reservations',()=>{
 assert.deepEqual(p.map(x=>[x.phase,x.width,x.sha]),[...([390,820,1440].map(w=>['before',w,baselineSha])),...([390,820,1440].map(w=>['after',w,candidateSha]))]);
 assert.equal(p.reduce((n,x)=>n+x.browserReserveMs,0),120000);
 assert.equal(p.reduce((n,x)=>n+x.storageReserveBytes,0),4200000);
 assert.equal(p.reduce((n,x)=>n+x.egressReserveBytes,0),9000000);
 assert.ok(p.every(x=>x.cacheTTL===0&&x.goToMs===5000&&x.actionMs===10000&&x.earliestSpacingMs===12000));
});
test('bounded diagnostic only, never closure or semantic authorization',()=>{
 const a=reviewQuickActionObservation(1,r);assert.equal(a.diagnosticAccepted,true);assert.equal(a.browserMsReported,3500);
 for(const k of ['automaticRetry','executionAuthorized','activationAuthorized','hardCapsVerified'])assert.equal(a[k],false);
 assert.equal(a.hold,true);
});
for(const [name,patch] of Object.entries({wrongRelease:{sha:candidateSha},wrongSlot:{slot:2},wrongWidth:{width:820},failed:{success:false},rateLimit:{status:429},originLogin:{originStatus:302},redirect:{redirectCount:1},production:{finalUrl:'https://aksarbenlocksmiths.com/admin/'},missingMeter:{browserMsHeader:null},zeroMeter:{browserMsHeader:'0'},negativeMeter:{browserMsHeader:'-1'},duplicateHeader:{browserMsHeader:'2000, 2000'},excessiveMeter:{browserMsHeader:'20001'},late:{responseAt:120001},oversizeResponse:{responseBytes:1500001},oversizePNG:{pngBytes:700001},wrongPNGWidth:{pngWidth:391},formatMissing:{formatNames:['screenshot']},formatAI:{formatNames:['screenshot','json']},emptyBoxes:{rectangles:[]},invalidBox:{rectangles:[{top:0,left:0,width:391,height:10},{top:30,left:0,width:390,height:10}]},customerContent:{html:'not accepted'}})){
 test('reject '+name,()=>{const a=reviewQuickActionObservation(1,{...r,...patch});assert.equal(a.diagnosticAccepted,false);assert.equal(a.hold,true);assert.equal(a.automaticRetry,false)});
}
test('second slot must follow rate spacing and distinct prior dispatch',()=>{
 const second={...r,slot:2,width:820,pngWidth:820,priorDispatchAt:88000};
 assert.equal(reviewQuickActionObservation(2,second).diagnosticAccepted,true);
 assert.equal(reviewQuickActionObservation(2,{...second,priorDispatchAt:88001}).diagnosticAccepted,false);
 assert.equal(reviewQuickActionObservation(2,{...second,priorDispatchAt:null}).diagnosticAccepted,false);
});
