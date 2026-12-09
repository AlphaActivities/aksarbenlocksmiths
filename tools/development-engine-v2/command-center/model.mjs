export const CLIENTS=Object.freeze([
 {id:'mike',name:'Mike',business:'Aksarben Locksmiths',initials:'ML',preview:'https://aksarben-admin-review.gta-alpha-activities.workers.dev/admin/'},
 {id:'missy',name:'Missy',business:'Real Estate CRM',initials:'MD',preview:'https://missy-crm-review.gta-alpha-activities.workers.dev/dashboard/login'},
 {id:'juan',name:'Juan',business:'Rodents Extermination',initials:'JR',preview:'https://rodents-admin-review.gta-alpha-activities.workers.dev/admin/'},
 {id:'darcy',name:'Darcy',business:'Pulse of Divinity',initials:'DR',preview:'https://divinity-crm-review.gta-alpha-activities.workers.dev/admin/'}
]);
const ids=new Set(CLIENTS.map(c=>c.id));
const safeCount=(n,max=10000)=>Number.isSafeInteger(n)&&n>=0&&n<=max;
const validTime=s=>typeof s==='string'&&!Number.isNaN(Date.parse(s));
// Public facing aliases only. Never rewrite canonical executor IDs or signed receipts.
// Engineering test 900 maps to 8000, 901 to 8001, ..., 917 to 8017.
export function batchTrack(id){
 const value=String(id??'');
 if(value==='0800')return 'engineering'; // Canonical internal batch for assignment 8018.
 if(/^9[0-9]{2}$/.test(value))return 'engineering';
 if(value==='011')return 'support'; // Historical standalone repair, not Batch 011.
 return 'delivery';
}
export function displayBatchId(id){
 const value=String(id??'');
 if(value==='0800')return '8018';
 return batchTrack(value)==='engineering'?String(8000+(Number(value)-900)):value;
}
export function splitBatchTracks(snapshot){
 return {
  delivery:snapshot.batches.filter(batch=>batchTrack(batch.id)==='delivery'),
  engineering:snapshot.batches.filter(batch=>batchTrack(batch.id)==='engineering'),
  support:snapshot.batches.filter(batch=>batchTrack(batch.id)==='support')
 };
}
export function groupBatchTotals(batches){
 return batches.reduce((totals,batch)=>{
  for(const key of ['total','verified','running','queued','blocked'])totals[key]+=batch[key];
  return totals;
 },{total:0,verified:0,running:0,queued:0,blocked:0});
}
export function batchPercentage(batch){
 const total=batch?.total??0,verified=batch?.verified??0;
 return total>0?Math.min(100,Math.floor(100*verified/total)):0;
}
export function normalizedBatch(input,{demo=false}={}){
 if(!input||typeof input!=='object'||Array.isArray(input))throw Error('Invalid batch');
 const id=String(input.id??'');
 if(demo?!/^demo-[a-z0-9-]{1,30}$/.test(id):!/^[0-9]{3,12}$/.test(id))throw Error('Invalid batch identifier');
 if(!ids.has(input.client))throw Error('Unknown client');
 const numbers=['total','verified','running','queued','blocked'];
 for(const field of numbers)if(!safeCount(input[field],10000))throw Error('Invalid batch count '+field);
 if(input.total>300||input.verified+input.running+input.queued+input.blocked!==input.total)throw Error('Inconsistent task count');
 if(input.updatedAt!==null&&!validTime(input.updatedAt))throw Error('Missing batch timestamp');
 // Null means the legacy execution registry has no trustworthy event timestamp.
 // Never substitute the current dashboard refresh time as a completion time.
 if(!['queued','running','verified','blocked'].includes(input.status))throw Error('Invalid batch state');
 if(input.status==='verified'&&input.verified!==input.total)throw Error('Unverified completion reported');
 return Object.freeze({id,client:input.client,total:input.total,verified:input.verified,running:input.running,queued:input.queued,blocked:input.blocked,status:input.status,updatedAt:input.updatedAt});
}
export function normalizeSnapshot(input,{demo=false}={}){
 if(!input||input.version!==1||!Array.isArray(input.batches)||input.batches.length>1000||!validTime(input.generatedAt))throw Error('Invalid status snapshot');
 if(demo&&input.mode!=='demo'||!demo&&input.mode!=='live')throw Error('Status mode mismatch');
 const batches=input.batches.map(b=>normalizedBatch(b,{demo}));
 const keys=new Set();
 for(const batch of batches){if(keys.has(batch.id))throw Error('Duplicated batch identifier');keys.add(batch.id)}
 const totals=batches.reduce((acc,b)=>{for(const key of ['total','verified','running','queued','blocked'])acc[key]+=b[key];return acc;},{total:0,verified:0,running:0,queued:0,blocked:0});
 return Object.freeze({version:1,mode:demo?'demo':'live',generatedAt:input.generatedAt,batches,totals});
}
export function featuredBatch(snapshot){
 return [...snapshot.batches].sort((a,b)=>{
  if(a.running!==b.running)return b.running-a.running;
  return (b.updatedAt?Date.parse(b.updatedAt):0)-(a.updatedAt?Date.parse(a.updatedAt):0);
 })[0]??null;
}
export function clientCounts(snapshot,clientId){
 if(!ids.has(clientId))throw Error('Unknown client');
 const mine=snapshot.batches.filter(b=>b.client===clientId&&batchTrack(b.id)==='delivery');
 return {batches:mine.length,verified:mine.reduce((s,b)=>s+b.verified,0),running:mine.reduce((s,b)=>s+b.running,0),blocked:mine.reduce((s,b)=>s+b.blocked,0)};
}
export const SAMPLE=Object.freeze({
 version:1,mode:'demo',generatedAt:'2026-12-07T00:00:00Z',
 batches:[{id:'demo-large-wave',client:'mike',total:300,verified:204,running:1,queued:95,blocked:0,status:'running',updatedAt:'2026-12-07T00:00:00Z'},
 {id:'demo-missy',client:'missy',total:12,verified:7,running:0,queued:5,blocked:0,status:'queued',updatedAt:'2026-12-06T22:00:00Z'},
 {id:'demo-juan',client:'juan',total:8,verified:5,running:0,queued:2,blocked:1,status:'blocked',updatedAt:'2026-12-06T21:00:00Z'},
 {id:'demo-darcy',client:'darcy',total:6,verified:1,running:0,queued:5,blocked:0,status:'queued',updatedAt:'2026-12-06T20:00:00Z'}]
});
export function escapeHtml(value){
 return String(value).replace(/[&<>"']/g,x=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[x]));
}
