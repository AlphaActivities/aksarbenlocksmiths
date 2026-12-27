import {test} from 'node:test';
import assert from 'node:assert/strict';
import {dimensions,ceilings,reviewBoundedPilot,reviewBrowserClosure} from './mike-bounded-pilot.review.mjs';
const hash=x=>x.repeat(64);
const plan=()=>({assignmentId:'8019',projectRef:'zkmpjxqalntloinlaxmh',candidateSha:'d39a24009d420f00e1d9bc6b0715f4a326a32069',scopeDigest:hash('a'),riskDigest:hash('b'),enforcementDigest:hash('c'),grantDigest:hash('d'),budget:[10,10,10,10,1000,10,10],operations:[{slot:1,operationId:'baseline_fixture',operationDigest:hash('e'),budget:[5,5,5,5,500,5,5]},{slot:2,operationId:'candidate_fixture',operationDigest:hash('f'),budget:[5,5,5,5,500,5,5]}]});
const reject=p=>{const r=reviewBoundedPilot(p);assert.equal(r.reviewable,false);assert.equal(r.executionAuthorized,false);assert.equal(r.activationAuthorized,false);assert.equal(r.migrationAuthorized,false);};
test('review is not activation or execution',()=>{const p=plan(),r=reviewBoundedPilot(p);assert.equal(r.reviewable,true);assert.equal(r.executionAuthorized,false);assert.equal(r.activationAuthorized,false);assert.equal(r.migrationAuthorized,false);assert.deepEqual(r.total,p.budget);p.operations[0].budget[0]=9;assert.equal(r.operations[0].budget[0],5);assert.ok(Object.isFrozen(r.operations[0].budget));});
for(const [i,d] of dimensions.entries()){
 test(d+' cumulative ceiling',()=>{const p=plan();p.operations[1].budget[i]++;reject(p);});
 test(d+' hard fixture ceiling',()=>{const p=plan();p.budget[i]=ceilings[i]+1;reject(p);});
}
for(const field of ['scopeDigest','riskDigest','enforcementDigest','grantDigest'])test('requires '+field,()=>{const p=plan();delete p[field];reject(p);});
for(const [field,value] of [['assignmentId','8020'],['projectRef','production'],['candidateSha','241564f990cfaf22e3fc618830895aa76114dc46']])test('wrong '+field,()=>{const p=plan();p[field]=value;reject(p);});
for(const [name,mutate] of [
 ['duplicate operation name',p=>p.operations[1].operationId=p.operations[0].operationId],['duplicate digest',p=>p.operations[1].operationDigest=p.operations[0].operationDigest],['out of order',p=>p.operations.reverse()],['negative',p=>p.operations[0].budget[0]=-1],['NaN',p=>p.budget[0]=NaN],['sparse',p=>delete p.budget[0]],['fraction',p=>p.budget[0]=0.5],['empty',p=>p.operations=[]],['unknown field',p=>p.execute=true],['zero operation',p=>p.operations[0].budget.fill(0)],['oversize',p=>p.operations=Array(13).fill(p.operations[0])]
])test(name,()=>{const p=plan();mutate(p);reject(p);});
test('null rejects',()=>reject(null));
const closure=()=>({expected:{sessionId:'12345678-1234-1234-1234-123456789abc',debitAt:1000,budgetMs:1000},session:{sessionId:'12345678-1234-1234-1234-123456789abc',startTime:1100,endTime:1600,closeReason:1},observedAt:1700});
test('terminal closure is evidence only, not release',()=>{const r=reviewBrowserClosure(closure());assert.equal(r.closureAccepted,true);assert.equal(r.durationMs,500);assert.equal(r.hold,true);assert.equal(r.automaticRetry,false);assert.equal(r.executionAuthorized,false);});
for(const [name,mutate] of [['wrong session',p=>p.session.sessionId='other'],['closing only',p=>delete p.session.endTime],['connection end only',p=>{delete p.session.endTime;p.session.connectionEndTime=1600;}],['after observation',p=>p.observedAt=1500],['too long including startup',p=>{p.session.endTime=2100;p.observedAt=2200;}],['before debit',p=>p.session.startTime=900],['missing reason',p=>delete p.session.closeReason],['negative reason',p=>p.session.closeReason=-1],['zero length',p=>p.session.endTime=p.session.startTime],['zero budget',p=>p.expected.budgetMs=0],['unbounded budget',p=>p.expected.budgetMs=120001]])
 test(name,()=>{const p=closure();mutate(p);const r=reviewBrowserClosure(p);assert.equal(r.closureAccepted,false);assert.equal(r.hold,true);assert.equal(r.automaticRetry,false);});
