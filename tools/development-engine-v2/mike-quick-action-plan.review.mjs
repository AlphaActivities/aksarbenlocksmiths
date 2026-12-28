// Detached feasibility check. No requests, tokens, browser launch, or live
// authorization. Provider request timeouts and retrospective usage are not
// independent hard caps on browser lifetime, egress, or shared account usage.
export const stagingUrl='https://aksarben-admin-review.gta-alpha-activities.workers.dev/admin/';
export const baselineSha='5881856e33b53e849c36d0ba1b9c598ed49f4388';
export const candidateSha='d39a24009d420f00e1d9bc6b0715f4a326a32069';
const widths=[390,820,1440];
const freeze=Object.freeze;
const hold=(reason)=>freeze({reviewOnly:true,hold:true,automaticRetry:false,executionAuthorized:false,activationAuthorized:false,hardCapsVerified:false,reason});
const exact=(o,k)=>o&&Object.getPrototypeOf(o)===Object.prototype&&Reflect.ownKeys(o).length===k.length&&k.every(x=>Object.hasOwn(o,x)&&Object.hasOwn(Object.getOwnPropertyDescriptor(o,x),'value'));
const hex=x=>typeof x==='string'&&/^[0-9a-f]{64}$/.test(x);
const int=(x,min,max)=>Number.isSafeInteger(x)&&x>=min&&x<=max;
// At most six planned provider calls, even if an attempt times out. Each
// requires its own persistent before-operation debit. Proposed reservation is
// not proof of available account-wide quota or actual resource enforcement.
export function describeQuickActionPlan(){
 return freeze(widths.flatMap((width,i)=>[freeze({phase:'before',slot:i+1,width,sha:baselineSha}),freeze({phase:'after',slot:i+4,width,sha:candidateSha})]).sort((a,b)=>a.slot-b.slot).map(c=>freeze({...c,providerPath:'/accounts/{account_id}/browser-rendering/snapshot',cacheTTL:0,goToMs:5000,actionMs:10000,browserReserveMs:20000,earliestSpacingMs:12000,storageReserveBytes:700000,egressReserveBytes:1500000,formats:freeze(['screenshot','scrape']),selector:'.c1-queue-group',url:stagingUrl})));
}
// This input is a bounded normalized summary from an independently trusted
// transport, not something to accept from a caller or origin page. It excludes
// secrets, raw HTML and customer data. No screenshot acceptance is derived here.
export function reviewQuickActionObservation(slot,receipt){
 const no=reason=>freeze({...hold(reason),diagnosticAccepted:false});
 try{
  if(!int(slot,1,6))return no("invalid slot");
  const p=describeQuickActionPlan()[slot-1];
  if(!p||!exact(receipt,['slot','phase','width','sha','debitDigest','priorDispatchAt','dispatchAt','responseAt','status','success','originStatus','finalUrl','redirectCount','browserMsHeader','responseBytes','pngDigest','pngWidth','pngHeight','pngBytes','rectangles','formatNames']))return no('invalid evidence shape');
  if(receipt.slot!==slot||receipt.phase!==p.phase||receipt.width!==p.width||receipt.sha!==p.sha||!hex(receipt.debitDigest)||!hex(receipt.pngDigest))return no('wrong capture identity');
  if(!int(receipt.dispatchAt,1,Number.MAX_SAFE_INTEGER)||!int(receipt.responseAt,receipt.dispatchAt,Number.MAX_SAFE_INTEGER)||receipt.responseAt-receipt.dispatchAt>p.browserReserveMs||
     (slot===1?receipt.priorDispatchAt!==null:!int(receipt.priorDispatchAt,1,receipt.dispatchAt-p.earliestSpacingMs)))return no('dispatch time or rate limit');
  if(receipt.status!==200||receipt.success!==true||receipt.originStatus!==200||receipt.finalUrl!==stagingUrl||receipt.redirectCount!==0)return no('failed or redirected snapshot');
  if(typeof receipt.browserMsHeader!=='string'||!/^[1-9][0-9]{0,8}$/.test(receipt.browserMsHeader)||Number(receipt.browserMsHeader)>p.browserReserveMs)return no('missing or excessive reported browser time');
  if(!int(receipt.responseBytes,1,p.egressReserveBytes)||!int(receipt.pngBytes,57,p.storageReserveBytes)||receipt.pngBytes>receipt.responseBytes||receipt.pngWidth!==p.width||!int(receipt.pngHeight,1,12000))return no('image or response bound');
  if(!Array.isArray(receipt.formatNames)||receipt.formatNames.length!==2||new Set(receipt.formatNames).size!==2||!p.formats.every(f=>receipt.formatNames.includes(f)))return no('snapshot format mismatch');
  if(!Array.isArray(receipt.rectangles)||receipt.rectangles.length<2||receipt.rectangles.length>12||receipt.rectangles.some(r=>!exact(r,['top','left','width','height'])||![r.top,r.left,r.width,r.height].every(Number.isFinite)||r.top<0||r.left<0||r.width<=0||r.height<=0||r.left+r.width>p.width||r.top+r.height>receipt.pngHeight))return no('invalid element boxes');
  // A measured gap is not computed CSS margin. A separate semantic proof and
  // authenticated release evidence are still required, along with closure and
  // per-resource guarantees. Never advance an assignment from this diagnostic.
  return freeze({...hold('usage and rectangles only; independent closure, resource caps, release and computed style proof missing'),diagnosticAccepted:true,browserMsReported:Number(receipt.browserMsHeader)});
 }catch{return no('invalid snapshot diagnostic')}
}
