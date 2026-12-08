import {MAX_OVERNIGHT_ASSIGNMENTS} from '../batch-identity.mjs';
// Pure offline patch. Does not upload, deploy or expose a Cloudflare Worker.
// Refuses to patch changed asset source without exact single-anchor matches.
const once=(source,before,after,description)=>{
 if(typeof source!=='string'||source.split(before).length!==2)
  throw Error('Command Center source changed: '+description);
 return source.replace(before,after);
};
const statusCode=String.raw`
async function loadOvernightOwnerStatus(){
 const box=$('overnight-owner-status');
 if(!box)return;
 box.hidden=true;box.textContent='';
 if(!ownerAllowed||!authState().signedIn)return;
 const epoch=authEpoch;
 try{
  const value=await ownerAuthorizedRpc('alpha_v2_overnight_owner_status');
  if(epoch!==authEpoch||!ownerAllowed||!authState().signedIn)return;
  if(!value||value.version!==1||value.batchId!=='0800'||
   value.productionAllowed!==false||value.additionalSpendCents!==0||
   !['disabled','registered','not-registered'].includes(value.state))
   throw Error('Untrusted overnight status');
  const empty=value.state==='not-registered';
  const counts=empty?[0,0,0,0,0,0]:
   [value.total,value.queued,value.running,value.verified,value.retryable,value.blocked];
  if(counts.some(n=>!Number.isSafeInteger(n)||n<0||n>${MAX_OVERNIGHT_ASSIGNMENTS})||
   (!empty&&(counts[0]<1||counts.slice(1).reduce((a,b)=>a+b,0)!==counts[0]||
    counts[2]>1||(value.state==='disabled'&&counts[2]!==0))))
   throw Error('Untrusted overnight status');
  const title=document.createElement('h3');
  title.textContent='Overnight assignment 8018';
  const detail=document.createElement('p');
  detail.className='description';
  const state=value.state==='disabled'?'Safely disabled':
   value.state==='not-registered'?'Not registered':'Protected checkpoint enabled';
  detail.textContent='Batch 0800, '+state+', '+counts[1]+' queued, '+
   counts[2]+' running, '+counts[3]+' verified. Production disallowed.';
  box.replaceChildren(title,detail);
  box.hidden=false;
 }catch{
  if(epoch===authEpoch&&ownerAllowed&&authState().signedIn){
   box.textContent='Overnight status temporarily unavailable.';
   box.hidden=false;
  }
 }
}
`;
export function patchOvernightUiAssets(assets){
 if(!assets||typeof assets!=='object'||Array.isArray(assets))
  throw Error('Original private Command Center assets are required');
 const next={...assets};
 next['/auth.mjs']=once(assets['/auth.mjs'],
  "'alpha_v2_command_center_register_push'].includes(name)",
  "'alpha_v2_command_center_register_push','alpha_v2_overnight_owner_status'].includes(name)",
  'exact existing owner RPC allowlist');
 next['/index.html']=once(assets['/index.html'],
  '<div id="lab-metrics" class="metrics" aria-label="Engineering verification counts"></div>',
  '<div id="lab-metrics" class="metrics" aria-label="Engineering verification counts"></div><div id="overnight-owner-status" class="panel section-gap" role="status" hidden></div>',
  'Engineering Lab container');
 let app=once(assets['/app.mjs'],
  "updateOwnerDraft,getOwnerBatchDetails} from './auth.mjs';",
  "updateOwnerDraft,getOwnerBatchDetails,ownerAuthorizedRpc} from './auth.mjs';",
  'owner auth imports');
 app=once(app," $('lab-diagnostics').textContent='';",
  " $('lab-diagnostics').textContent='';\n const overnight=$('overnight-owner-status');if(overnight){overnight.hidden=true;overnight.textContent='';}",
  'owner logout protected view');
 app=once(app,'let authEpoch=0;\nasync function refresh(animate=false){',
  'let authEpoch=0;\n'+statusCode+'\nasync function refresh(animate=false){',
  'owner refresh integration');
 app=once(app,'  setOwnerView(true);\n  if((animate||initialReveal)',
  '  setOwnerView(true);\n  void loadOvernightOwnerStatus();\n  if((animate||initialReveal)',
  'post login owner status refresh');
 next['/app.mjs']=app;
 return next;
}
