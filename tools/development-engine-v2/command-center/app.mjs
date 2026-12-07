import {CLIENTS,SAMPLE,normalizeSnapshot,batchPercentage,featuredBatch,clientCounts,escapeHtml} from './model.mjs';
import {loginOwner,logoutOwner,fetchOwnerSnapshot,authState,signupOwner,createOwnerDraft,listOwnerDrafts} from './auth.mjs';
const $=id=>document.getElementById(id);
const demoSnapshot=()=>normalizeSnapshot(SAMPLE,{demo:true});
function clearProtectedView(reason='Private status locked. Sign in again to view execution records.'){
 ownerAllowed=false;
 $('draft-submit').disabled=true;
 $('draft-refresh').disabled=true;
 $('draft-list').textContent='';
 $('draft-feedback').textContent='Owner authorization required before you can save.';
 currentMode='demo';
 render(demoSnapshot());
 $('mode-banner').textContent=reason;
 $('mode-banner').classList.remove('live');
 $('sync-state').textContent='Private status locked';
}
const fmt=n=>Intl.NumberFormat('en-US').format(n);
const dateTime=value=>{try{return new Intl.DateTimeFormat('en-US',{month:'short',day:'numeric',hour:'numeric',minute:'2-digit'}).format(new Date(value))}catch{return 'Unknown'}};
let snapshot=normalizeSnapshot(SAMPLE,{demo:true});
let currentMode='demo';
let ownerAllowed=false,draftRequestId=null;
function metric(label,value,kind){
 return '<article class="metric" data-kind="'+escapeHtml(kind)+'"><div class="label">'+escapeHtml(label)+'</div><div class="value">'+fmt(value)+'</div></article>';
}
function batchView(batch){
 const pc=batchPercentage(batch),name=CLIENTS.find(c=>c.id===batch.client)?.name??'Client';
 return '<article class="panel"><div class="batch-head"><div><div class="batch-title">'+escapeHtml(batch.id)+'</div><p class="batch-subtitle">'+escapeHtml(name)+' · Last updated '+escapeHtml(dateTime(batch.updatedAt))+'</p></div><span class="chip">'+escapeHtml(batch.status)+'</span></div>'+
 '<div class="progress-head"><span class="progress-title">Independently verified</span><span class="progress-percent">'+pc+'%</span></div>'+
 '<div class="bar-track" role="progressbar" aria-label="Verified improvements" aria-valuenow="'+batch.verified+'" aria-valuemin="0" aria-valuemax="'+batch.total+'"><div class="bar-fill" style="width:'+pc+'%"></div></div>'+
 '<div class="batch-counts">'+
 '<div class="batch-count">Verified<strong class="green">'+fmt(batch.verified)+'</strong></div>'+
 '<div class="batch-count">Running<strong>'+fmt(batch.running)+'</strong></div>'+
 '<div class="batch-count">Queued<strong>'+fmt(batch.queued)+'</strong></div>'+
 '<div class="batch-count">Blocked<strong class="red">'+fmt(batch.blocked)+'</strong></div>'+
 '</div></article>';
}
function clientView(client,compact=false){
 const stats=clientCounts(snapshot,client.id);
 const description=stats.batches?fmt(stats.batches)+' batch records · '+fmt(stats.verified)+' verified':'No batch records yet';
 return '<article class="client-card"><div class="client-mark" aria-hidden="true">'+escapeHtml(client.initials)+'</div><div class="client-content"><div class="client-name">'+escapeHtml(client.name)+'</div><div class="client-detail">'+escapeHtml(compact?client.business:client.business+' · '+description)+'</div></div>'+
 (compact?'':'<a class="client-link" href="'+client.preview+'" target="_blank" rel="noopener noreferrer" aria-label="Open private preview for '+escapeHtml(client.name)+'">Preview ↗</a>')+'</article>';
}
export function render(snapshotToShow=snapshot){
 snapshot=snapshotToShow;
 const counts=snapshot.totals;
 $('metrics').innerHTML=metric('Verified',counts.verified,'verified')+metric('Running',counts.running,'running')+metric('Queued',counts.queued,'queued')+metric('Blocked',counts.blocked,'blocked');
 const selected=featuredBatch(snapshot);
 $('featured-batch').innerHTML=selected?batchView(selected):'<div class="panel"><h3>No batches registered</h3><p>New assignments will appear after verified intake.</p></div>';
 $('batch-list').innerHTML=snapshot.batches.length?[...snapshot.batches].sort((a,b)=>Date.parse(b.updatedAt)-Date.parse(a.updatedAt)).map(batchView).join(''):'<div class="panel"><h3>No batches yet</h3><p>Nothing is currently registered.</p></div>';
 $('client-list').innerHTML=CLIENTS.map(x=>clientView(x)).join('');
 $('client-mini').innerHTML=CLIENTS.map(x=>clientView(x,true)).join('');
 $('updated-at').textContent='Updated '+dateTime(snapshot.generatedAt);
 $('overview-mode').textContent=snapshot.mode==='live'?'Authenticated':'Demo';
 $('overview-mode').classList.toggle('live',snapshot.mode==='live');
 $('mode-banner').textContent=snapshot.mode==='live'?'Authenticated execution status, verified receipts only':'DEMO MODE · Sample progress only. No live client data is shown.';
 $('mode-banner').classList.toggle('live',snapshot.mode==='live');
 $('sync-state').textContent=snapshot.mode==='live'?'Authenticated status':'Read only demo';
}
function showTab(tab){
 const names=['overview','batches','assignments','clients','settings'];
 if(!names.includes(tab))return;
 document.querySelectorAll('[data-panel]').forEach(panel=>panel.hidden=panel.id!==tab);
 document.querySelectorAll('[data-tab]').forEach(button=>{
  if(button.dataset.tab===tab)button.setAttribute('aria-current','page');
  else button.removeAttribute('aria-current');
 });
}
export async function readProtectedStatus(fetchImpl=fetch){
 const url=new URL('./api/status',window.location.href);
 const controller=new AbortController();
 const timeout=setTimeout(()=>controller.abort(),7000);
 try{
  const response=await fetchImpl(url,{credentials:'same-origin',cache:'no-store',redirect:'error',signal:controller.signal,headers:{'Accept':'application/json'}});
  if(!response.ok)throw Error(response.status===401||response.status===403?'Authentication required':'Status unavailable');
  if(!response.headers.get('content-type')?.includes('application/json'))throw Error('Invalid protected response');
  const body=await response.json();
  return normalizeSnapshot(body);
 }finally{clearTimeout(timeout)}
}
let authEpoch=0;
async function refresh(){
 const startedEpoch=authEpoch;
 const button=$('refresh');
 if(button.disabled||!authState().signedIn)return;
 button.disabled=true;
 try{
  const live=normalizeSnapshot(await fetchOwnerSnapshot());
  if(startedEpoch!==authEpoch||!authState().signedIn)return;
  currentMode='live';
  ownerAllowed=true;
  $('draft-submit').disabled=false;
  $('draft-refresh').disabled=false;
  $('draft-feedback').textContent='Private inbox ready. Saving a draft never runs an assignment.';
  render(live);
  await loadDrafts();
 }catch{
  if(startedEpoch!==authEpoch)return;
  // Never retain previously authenticated progress after a failed or revoked session.
  clearProtectedView('PRIVATE STATUS LOCKED · Live progress unavailable. Sign in again to verify access.');
  if(!authState().signedIn){
    $('owner-login').hidden=false;
    $('owner-controls').hidden=true;
  }
 }finally{button.disabled=false}
}

function renderDrafts(drafts){
 if(!ownerAllowed){$('draft-list').textContent='';return;}
 $('draft-list').innerHTML=drafts.length?drafts.map(d=>{
  const title=escapeHtml(String(d.title??'')),client=CLIENTS.find(x=>x.id===d.client)?.name??'Client';
  return '<article class="panel draft-card"><div class="batch-head"><div class="batch-title">'+title+'</div><span class="chip">Draft only</span></div>'+
   '<p>'+escapeHtml(client)+' · '+escapeHtml(String(d.createdAt??''))+'</p><details><summary>View instructions</summary><p class="draft-details">'+escapeHtml(String(d.instructions??''))+'</p></details></article>';
 }).join(''):'<article class="panel"><p>No private drafts yet. The executor remains untouched.</p></article>';
}
async function loadDrafts(){
 if(!ownerAllowed)return;
 const epoch=authEpoch;
 try{
  const drafts=await listOwnerDrafts();
  if(!ownerAllowed||epoch!==authEpoch)return;
  renderDrafts(drafts);
 }catch{
  if(epoch!==authEpoch)return;
  $('draft-list').textContent='Unable to refresh drafts. Verify owner access.';
 }
}

export function bootstrap(){
 $('signup-submit').addEventListener('click',async()=>{
   const button=$('signup-submit'),feedback=$('login-feedback');
   button.disabled=true;feedback.textContent='Requesting owner account…';
   try{
     await signupOwner($('login-email').value,$('login-password').value);
     $('login-password').value='';
     feedback.textContent='Registration requested. Verify the email message, then request owner approval before live login.';
   }catch(error){feedback.textContent=error.message}
   finally{button.disabled=false}
 });
 $('draft-form').addEventListener('submit',async event=>{
   event.preventDefault();
   const button=$('draft-submit'),feedback=$('draft-feedback');
   if(!ownerAllowed||!authState().signedIn){feedback.textContent='Owner sign in is required.';return;}
   const requestId=draftRequestId??crypto.randomUUID();
   draftRequestId=requestId;
   button.disabled=true;feedback.textContent='Saving private draft…';
   try{
     await createOwnerDraft({requestId,client:$('draft-client').value,title:$('draft-title').value,instructions:$('draft-instructions').value});
     draftRequestId=null;
     $('draft-title').value='';$('draft-instructions').value='';
     feedback.textContent='Draft saved privately. No autonomous execution was released.';
     await loadDrafts();
   }catch(error){feedback.textContent=error.message;}
   finally{button.disabled=!ownerAllowed}
 });
 for(const id of ['draft-client','draft-title','draft-instructions'])$(id).addEventListener('input',()=>{draftRequestId=null});
 $('draft-refresh').addEventListener('click',()=>void loadDrafts());
 $('login-form').addEventListener('submit',async event=>{
   event.preventDefault();
   const button=$('login-submit'),feedback=$('login-feedback');
   button.disabled=true;feedback.textContent='Verifying owner account…';
   try{
     await loginOwner($('login-email').value,$('login-password').value);
     authEpoch++;
     $('login-password').value='';
     $('owner-login').hidden=true;
     $('owner-controls').hidden=false;
     feedback.textContent='';
     await refresh();
   }catch(error){feedback.textContent=error.message;logoutOwner();clearProtectedView();$('owner-login').hidden=false;$('owner-controls').hidden=true}
   finally{button.disabled=false}
 });
 $('logout').addEventListener('click',()=>{
   authEpoch++;logoutOwner();clearProtectedView('Signed out. Sample status only.');
   $('owner-login').hidden=false;$('owner-controls').hidden=true;
 });
 document.querySelectorAll('[data-tab]').forEach(b=>b.addEventListener('click',()=>showTab(b.dataset.tab)));
 $('refresh').addEventListener('click',()=>void refresh());
 render(snapshot);
 // Wait for explicit owner login, never fetch live status anonymously.
 document.addEventListener('visibilitychange',()=>{if(!document.hidden&&authState().signedIn)void refresh()});
 setInterval(()=>{if(!document.hidden&&authState().signedIn)void refresh()},30000);
 if('serviceWorker' in navigator&&window.isSecureContext)navigator.serviceWorker.register('./sw.js',{scope:'./'}).catch(()=>{});
}
if(typeof document!=='undefined')bootstrap();
