import {CLIENTS,SAMPLE,normalizeSnapshot,batchPercentage,featuredBatch,clientCounts,escapeHtml,batchTrack,displayBatchId,splitBatchTracks,groupBatchTotals} from './model.mjs';
import {loginOwner,logoutOwner,fetchOwnerSnapshot,authState,restoreOwner,signupOwner,createOwnerDraft,listOwnerDrafts,getEngineeringFailureDetails,updateOwnerDraft,getOwnerBatchDetails,getOwnerApprovalReviews,recordOwnerApprovalReview,ownerAuthorizedRpc} from './auth.mjs';
import {wireTactileFeedback} from './haptics.mjs';
import {loadNotifications,markNotificationsRead,enableDeviceNotifications,sendDeviceTest,notificationReadiness,getDevicePushSubscription,getActivePushRegistration} from './notifications.mjs';
const $=id=>document.getElementById(id);
const demoSnapshot=()=>normalizeSnapshot(SAMPLE,{demo:true});
function showAuthChecking(){
 $('auth-screen').classList.add('auth-checking');
 $('auth-screen').hidden=false;
 $('owner-login').hidden=true;
 $('auth-loading').hidden=false;
 $('protected-app').hidden=true;
 document.body.classList.add('auth-locked');
}
function showOwnerLogin(){
 $('auth-screen').classList.remove('auth-checking');
 $('owner-login').hidden=false;
 $('auth-loading').hidden=true;
}
function setOwnerView(unlocked){
 document.body.classList.toggle('auth-locked',!unlocked);
 $('auth-screen').hidden=unlocked;
 if(!unlocked)showOwnerLogin();
 $('protected-app').hidden=!unlocked;
 $('owner-controls').hidden=!unlocked;
 if(!unlocked)window.scrollTo(0,0);
}
function clearProtectedView(reason='Private status locked. Sign in again to view execution records.'){
 ownerAllowed=false;batchDetails=[];
 editingDraftId=null;draftRequestId=null;draftItems=[];approvalReviews=[];
 $('approval-list').textContent='';$('approval-feedback').textContent='Owner authorization required.';
 $('draft-title').value='';$('draft-instructions').value='';
 $('draft-submit').textContent='Save private assignment draft';
 $('draft-cancel-edit').hidden=true;
 $('draft-submit').disabled=true;
 $('draft-refresh').disabled=true;
 $('draft-list').textContent='';
 $('lab-diagnostics').textContent='';
 const overnight=$('overnight-owner-status');if(overnight){overnight.hidden=true;overnight.textContent='';}
 $('notifications-list').textContent='';notifications=[];
 $('notification-count').hidden=true;
 $('test-notifications').disabled=true;
 $('confirm-push-observed').disabled=true;
 $('push-test-status').textContent='Owner authorization required.';
 if('clearAppBadge' in navigator)void navigator.clearAppBadge().catch(()=>{});
 closeOwnerMenu();
 $('draft-feedback').textContent='Owner authorization required before you can save.';
 currentMode='demo';
 render(demoSnapshot());
 $('mode-banner').textContent=reason;
 $('mode-banner').classList.remove('live');
 $('sync-state').textContent='Private status locked';
 setOwnerView(false);
}
const fmt=n=>Intl.NumberFormat('en-US').format(n);
const statusSymbols={verified:'✓',running:'●',queued:'○',blocked:'!'};
function readableObjective(task,batch){
 const raw=String(task?.title||'');
 if(batch.id==='0800')return 'Made Mike’s callback queue accent stripe thicker, from 3 pixels to 5 pixels, in private staging.';
 const first=raw.split(/(?:Return JSON|\\n|\\r|\.\s+Return |\s*\{\s*border:)/)[0].trim();
 return first.length>180?first.slice(0,177)+'…':first||'Engineering task';
}
function friendlySummary(details,batch){
 if(batch.id==='0800')return 'Mike’s private callback queue update was independently verified and deployed to private staging. Production remains unchanged.';
 const value=String(details?.summary||'');
 const sentence=value.split(/(?:Return JSON|\\n|\\r|\.\s+Return )/)[0].trim();
 return sentence.length>300?sentence.slice(0,297)+'…':sentence||'No readable summary recorded.';
}

const reportDate=value=>value?dateTime(value):'Not recorded';
function syntheticEvidenceGallery(batch,items){
 const verified=items.some(t=>t?.evidence?.visualEvidenceDigest==='cb4e0ce46a172f9a25fe70db38aa697c0fc8416ec5ab62c4ccf3cacffae77247');
 if(batch.id!=='0800'||!verified)return '<p class="fine">No original screenshots are attached for this assignment.</p>';
 const sizes=[390,820,1440];
 return '<p class="fine">Three genuine synthetic browser acceptance captures from the original 8018 GitHub run. These are optimized previews, not final private staging screenshots or before and after comparisons.</p>'+
 '<div class="evidence-gallery">'+sizes.map((width,i)=>'<details class="evidence-shot"><summary>'+['iPhone size','Tablet size','Desktop size'][i]+' · '+width+'px</summary>'+
 '<img loading="lazy" decoding="async" src="/evidence/8018-'+width+'.webp" alt="Synthetic browser acceptance screenshot at '+width+' pixels, not live staging" width="210">'+
 '<p class="fine">Synthetic acceptance screenshot, '+width+' pixel original viewport.</p></details>').join('')+'</div>'+
 '<p><a class="evidence-action" href="https://github.com/AlphaActivities/aksarbenlocksmiths/actions/runs/48220789291" target="_blank" rel="noopener noreferrer">Open original full resolution GitHub evidence archive</a></p>';
}

function reportSections(batch,details){
 const name=CLIENTS.find(c=>c.id===batch.client)?.name||'Unassigned';
 const items=details?.tasks||[];
 const checks=items.map(t=>'<div class="report-check" data-kind="'+escapeHtml(t.status)+'"><span class="report-check-mark">'+escapeHtml(statusSymbols[t.status]||'•')+'</span><div><strong>'+escapeHtml(readableObjective(t,batch))+'</strong><p>'+escapeHtml(statusNames[t.status]||t.status)+' · '+escapeHtml(t.occurredAt?dateTime(t.occurredAt):'Timestamp not recorded')+'</p>'+(t.reason?'<p class="task-reason">'+escapeHtml(t.reason)+'</p>':'')+taskEvidence(t,batch.client)+'</div></div>').join('');
 return '<div class="engineering-report"><div class="report-header"><span class="chip" data-status="'+escapeHtml(batch.status)+'">'+escapeHtml(batch.status)+'</span><strong>'+escapeHtml(name)+'</strong></div>'+
 '<p class="report-summary">'+escapeHtml(friendlySummary(details,batch))+'</p>'+
 '<div class="report-facts"><div><span>Assignment registered</span><strong>'+escapeHtml(reportDate(details?.startedAt))+'</strong></div><div><span>Verified completion</span><strong>'+escapeHtml(reportDate(details?.completedAt))+'</strong></div>'+
 (batch.id==='0800'?'<div><span>Candidate browser test started</span><strong>'+escapeHtml(reportDate('2026-12-09T03:25:40Z'))+'</strong></div><div><span>Staging deployment test started</span><strong>'+escapeHtml(reportDate('2026-12-09T05:33:57Z'))+'</strong></div>':'')+'</div>'+
 '<div class="report-subheading">Verification and task evidence</div>'+(checks||'<p class="fine">No individual evidence recorded.</p>')+
 '<div class="report-subheading">Visual evidence gallery</div>'+
 syntheticEvidenceGallery(batch,items)+'</div>';
}

const dateTime=value=>{try{return new Intl.DateTimeFormat('en-US',{month:'short',day:'numeric',year:'numeric',hour:'numeric',minute:'2-digit',timeZoneName:'short'}).format(new Date(value))}catch{return 'Unknown'}};
let snapshot=normalizeSnapshot(SAMPLE,{demo:true});
let currentMode='demo';
let ownerAllowed=false,draftRequestId=null,editingDraftId=null,draftItems=[],approvalReviews=[],notifications=[],batchDetails=[];
const statusNames={verified:'Verified',running:'Running',queued:'Queued',blocked:'Blocked'};
function findDetails(id){return batchDetails.find(x=>x.id===id)}
const reportRepos={mike:'aksarbenlocksmiths',missy:'Missy-dours-homes',juan:'Rodents-Extermination',darcy:'Pulse-of-divinity'};
function reportText(batch,details){
 const displayClient=CLIENTS.find(c=>c.id===batch.client)?.name||'Unassigned';
 const start=details?.startedAt?Date.parse(details.startedAt):NaN;
 const finish=details?.completedAt?Date.parse(details.completedAt):NaN;
 const duration=Number.isFinite(start)&&Number.isFinite(finish)&&finish>=start?'Duration: '+Math.round((finish-start)/1000)+' seconds':'Duration: Not recorded';
 const base=reportRepos[batch.client]?'https://github.com/AlphaActivities/'+reportRepos[batch.client]:null;
 return ['Assignment '+displayBatchId(batch.id), 'Client: '+displayClient, 'Status: '+batch.status,
 'Registered: '+(details?.startedAt||'Not recorded'), 'Completed: '+(details?.completedAt||'Not recorded'),
 duration,'Summary: '+(details?.summary||'No summary recorded'),
 ...(details?.tasks||[]).flatMap(t=>{
  const lines=['Task '+t.position+': '+String(t.title||'Task'),'Status: '+t.status,'Recorded: '+(t.occurredAt||'Not recorded')];
  if(t.workflowStartedAt)lines.push('GitHub workflow started: '+t.workflowStartedAt);
  if(t.workflowReportedAt)lines.push('GitHub workflow status updated: '+t.workflowReportedAt);
  if(t.reason)lines.push('Reason: '+t.reason);
  const evidence=t.evidence||{};
  for(const [key,val] of Object.entries(evidence)){
   if(!['candidateSha','stagingCommit','stagingRunId','visualEvidenceDigest','browserRunId','stagingVersion'].includes(key)||!['string','number'].includes(typeof val))continue;
   lines.push(key+': '+val);
   if(base&&['candidateSha','stagingCommit'].includes(key)&&typeof val==='string'&&/^[a-f0-9]{40}$/.test(val))lines.push(base+'/commit/'+val);
   if(base&&['stagingRunId','browserRunId'].includes(key)&&Number.isSafeInteger(val)&&val>0)lines.push(base+'/actions/runs/'+val);
  }
  return lines;
 })].join('\n');
}
function copyReportButton(value){return '<button type="button" data-copy-report="'+escapeHtml(value)+'">Copy engineering report</button><span role="status" class="fine"></span>'}
function taskEvidence(task,client){
 const e=task?.evidence;
 if(!e||typeof e!=='object'||Array.isArray(e))return '<p class="fine">No additional verification links recorded.</p>';
 const repo=reportRepos[client],base=repo?'https://github.com/AlphaActivities/'+repo:null;
 const parts=[];
 const labels={candidateSha:'Review exact code change',stagingCommit:'View deployed staging change',stagingRunId:'View staging deployment test',browserRunId:'View browser acceptance test'};
 for(const key of ['candidateSha','stagingCommit']){
  if(base&&typeof e[key]==='string'&&/^[a-f0-9]{40}$/.test(e[key]))parts.push('<p><a class="evidence-action" href="'+base+'/commit/'+e[key]+'" target="_blank" rel="noopener noreferrer">'+labels[key]+'</a></p>');
 }
 for(const key of ['stagingRunId','browserRunId']){
  if(base&&Number.isSafeInteger(e[key])&&e[key]>0)parts.push('<p><a class="evidence-action" href="'+base+'/actions/runs/'+e[key]+'" target="_blank" rel="noopener noreferrer">'+labels[key]+'</a></p>');
 }
 if(typeof e.visualEvidenceDigest==='string'&&/^[a-f0-9]{64}$/.test(e.visualEvidenceDigest))parts.push('<p class="fine">Visual receipt recorded. Open the visual evidence gallery below when previews are available.</p>');
 if(typeof e.stagingVersion==='string'&&/^[0-9a-f-]{36}$/.test(e.stagingVersion))parts.push('<p class="fine">Private staging version recorded.</p>');
 return parts.join('')||'<p class="fine">No additional verification links recorded.</p>';
}
function taskRows(details,client){
 return (details?.tasks||[]).map(t=>{
  const observed=t.occurredAt?'Recorded '+dateTime(t.occurredAt):'Assignment event time not recorded';
  const githubTime=t.workflowReportedAt?'<p class="fine">GitHub verification updated '+escapeHtml(dateTime(t.workflowReportedAt))+' (verified source time, not full assignment duration)</p>':'';
  const reason=t.reason?'<p class="task-reason">Reason: '+escapeHtml(t.reason)+'</p>':'';
  return '<div class="task-row" data-kind="'+escapeHtml(t.status)+'"><div class="task-row-content"><span class="task-number">'+escapeHtml(t.position)+'</span><div><strong>'+escapeHtml(t.title||'Task')+'</strong><p class="fine">'+escapeHtml(statusNames[t.status]||t.status)+' · '+escapeHtml(observed)+'</p>'+githubTime+reason+taskEvidence(t,client)+'</div></div></div>';
 }).join('');
}
function notificationReport(x){
 const match=/\bAssignment (\d+)\b/i.exec(x.title);
 const assignmentId=x.assignmentId||match?.[1];
 const batch=assignmentId?snapshot.batches.find(b=>displayBatchId(b.id)===assignmentId):null;
 const details=batch?findDetails(batch.id):null;
 const value=batch?reportText(batch,details):[x.title,x.message,x.createdAt,'No linked assignment report recorded.'].join('\n');
 return '<details><summary>View engineering report</summary>'+(batch?reportSections(batch,details):'<p class="fine">'+escapeHtml(value)+'</p>')+'<details class="report-technical"><summary>Raw technical receipt</summary><p>'+escapeHtml(value)+'</p></details>'+copyReportButton(value)+'</details>';
}
function metric(label,value,kind,track='delivery'){
 return '<button type="button" class="metric metric-action" aria-pressed="false" data-kind="'+escapeHtml(kind)+'" data-status-filter="'+escapeHtml(kind)+'" data-track="'+escapeHtml(track)+'" aria-label="View '+escapeHtml(label.toLowerCase())+' assignments, '+fmt(value)+'"><span class="label">'+escapeHtml(label)+'</span><span class="value">'+fmt(value)+'</span><span class="metric-caption">Assignments · View details</span></button>';
}
function batchView(batch){
 const pc=batchPercentage(batch),name=CLIENTS.find(c=>c.id===batch.client)?.name??'Client',lab=batchTrack(batch.id)==='engineering',details=findDetails(batch.id);
 const start=details?.startedAt?'Batch registered '+dateTime(details.startedAt):'Batch registration time not recorded';
 const completed=details?.completedAt?'Completed '+dateTime(details.completedAt):'Completion time not recorded';
 const summary=details?friendlySummary(details,batch):'Individual task details are not yet available for this batch.';
 return '<article class="panel batch-card" data-batch-id="'+escapeHtml(batch.id)+'"><div class="batch-head"><div><div class="batch-title">'+escapeHtml(batch.id==='0800'?'Assignment 8018':batch.id==='011'?'Support checkpoint 011':lab?'Test '+displayBatchId(batch.id):'Batch '+displayBatchId(batch.id))+'</div></div><span class="chip" data-status="'+escapeHtml(batch.status)+'">'+escapeHtml(batch.status)+'</span></div><p class="batch-subtitle">'+escapeHtml(name)+' · '+escapeHtml(start)+' · '+escapeHtml(completed)+'</p>'+
 '<p class="batch-summary">'+escapeHtml(summary)+'</p><div class="progress-head"><span class="progress-title">Independently verified assignments</span><span class="progress-percent">'+pc+'%</span></div>'+
 '<div class="bar-track" role="progressbar" aria-label="Verified improvements" aria-valuenow="'+batch.verified+'" aria-valuemin="0" aria-valuemax="'+batch.total+'"><div class="bar-fill" style="width:'+pc+'%"></div></div>'+
 '<div class="batch-counts">'+['verified','running','queued','blocked'].map(k=>'<button type="button" class="batch-count" data-batch-filter="'+escapeHtml(batch.id)+'" data-status-filter="'+k+'">'+statusNames[k]+'<strong class="'+k+'">'+fmt(batch[k])+'</strong></button>').join('')+'</div>'+
 '<details class="batch-details"><summary>View '+fmt(batch.total)+' assignment'+(batch.total===1?'':'s')+' and evidence</summary><div class="task-list">'+(snapshot.mode==='live'?(reportSections(batch,details)):'<p class="fine">Example data only. Sign in to view evidence.</p>')+'</div><details class="report-technical"><summary>Raw technical receipt</summary><p>'+escapeHtml(reportText(batch,details))+'</p></details>'+copyReportButton(reportText(batch,details))+'</details></article>';
}
function clientView(client,compact=false){
 const stats=clientCounts(snapshot,client.id);
 const description=stats.batches?fmt(stats.batches)+' batch records · '+fmt(stats.verified)+' verified':'No batch records yet';
 return '<article class="client-card"><div class="client-mark" aria-hidden="true">'+escapeHtml(client.initials)+'</div><div class="client-content"><div class="client-name">'+escapeHtml(client.name)+'</div><div class="client-detail">'+escapeHtml(compact?client.business:client.business+' · '+description)+'</div></div>'+
 (compact?'':'<a class="client-link" href="'+client.preview+'" target="_blank" rel="noopener noreferrer" aria-label="Open private preview for '+escapeHtml(client.name)+'">Preview ↗</a>')+'</article>';
}
export function render(snapshotToShow=snapshot){
 const expanded=[...document.querySelectorAll('.batch-card[data-batch-id]')].filter(card=>card.querySelector('details.batch-details')?.open).map(card=>({id:card.dataset.batchId,technical:!!card.querySelector('details.report-technical[open]'),shots:[...card.querySelectorAll('.evidence-shot')].map((d,i)=>d.open?i:null).filter(i=>i!==null)}));
 snapshot=snapshotToShow;
 const tracks=splitBatchTracks(snapshot),counts=groupBatchTotals(tracks.delivery),labCounts=groupBatchTotals(tracks.engineering);
 $('metrics').innerHTML=metric('Verified',counts.verified,'verified')+metric('Running',counts.running,'running')+metric('Queued',counts.queued,'queued')+metric('Blocked',counts.blocked,'blocked','engineering');
 const selected=[...tracks.delivery].sort((a,b)=>Number(b.id)-Number(a.id))[0]??null;
 $('featured-batch').innerHTML=selected?batchView(selected):'<div class="panel"><h3>No active delivery batches</h3><p>Earlier Batch 001 records are archived separately from engineering tests.</p></div>';
 const deliverySorted=[...tracks.delivery].sort((a,b)=>Number(b.id)-Number(a.id));
 const supportCheck=tracks.support.find(b=>b.id==='011');
 const nextPlanned=snapshot.mode==='live'&&!tracks.delivery.some(b=>b.id==='002');
 const plannedCard=nextPlanned?'<article class="panel"><div class="batch-head"><div class="batch-title">Batch 002</div><span class="chip">Planned</span></div><p class="description">The original second client delivery batch has not been registered or released. No execution is being claimed.</p>'+(
   supportCheck?'<p class="fine">Related standalone checkpoint: Assignment 011, '+(supportCheck.verified===supportCheck.total?'verified':'not verified')+'. This does not count as a completed Batch 002 task until its objectives are reconciled.</p>':''
 )+'</article>':'';
 $('batch-list').innerHTML=(deliverySorted.map(batchView).join('')+plannedCard+(supportCheck?'<h3 class="support-divider">Separate support checkpoint</h3>'+batchView(supportCheck):''))||'<div class="panel"><h3>No client delivery batches registered</h3></div>';
 $('lab-metrics').innerHTML=metric('Verified',labCounts.verified,'verified','engineering')+metric('Running',labCounts.running,'running','engineering')+metric('Queued',labCounts.queued,'queued','engineering')+metric('Blocked',labCounts.blocked,'blocked','engineering');
 $('lab-list').innerHTML=tracks.engineering.length?[...tracks.engineering].sort((a,b)=>a.id==='0800'?-1:b.id==='0800'?1:Number(b.id)-Number(a.id)).map(batchView).join(''):'<div class="panel"><p>No engineering tests registered.</p></div>';
 $('client-list').innerHTML=CLIENTS.map(x=>clientView(x)).join('');
 $('client-mini').innerHTML=CLIENTS.map(x=>clientView(x,true)).join('');
 $('updated-at').textContent='Updated '+dateTime(snapshot.generatedAt);
 $('overview-mode').textContent=snapshot.mode==='live'?'Authenticated':'Demo';
 $('overview-mode').classList.toggle('live',snapshot.mode==='live');
 $('mode-banner').textContent='';
 $('mode-banner').classList.toggle('live',snapshot.mode==='live');
 $('sync-state').textContent=snapshot.mode==='live'?'Authenticated status':'Read only demo';
 for(const [track,filter] of [...activeStatusFilters])focusAssignmentStatus(filter.kind,track,filter.selectedBatch,false);
 for(const previous of expanded){
  for(const card of document.querySelectorAll('.batch-card[data-batch-id="'+previous.id+'"]')){
   const section=card.querySelector('details.batch-details');if(section)section.open=true;
   const raw=card.querySelector('details.report-technical');if(raw)raw.open=previous.technical;
   card.querySelectorAll('.evidence-shot').forEach((shot,i)=>shot.open=previous.shots.includes(i));
  }
 }
}
function closeOwnerMenu(){
 $('owner-menu').hidden=true;
 $('menu-backdrop').hidden=true;
 $('menu-toggle').setAttribute('aria-expanded','false');
 $('menu-toggle').setAttribute('aria-label','Open navigation');
}
function toggleOwnerMenu(){
 const opened=$('owner-menu').hidden;
 $('owner-menu').hidden=!opened;
 $('menu-backdrop').hidden=!opened;
 $('menu-toggle').setAttribute('aria-expanded',String(opened));
 $('menu-toggle').setAttribute('aria-label',opened?'Close navigation':'Open navigation');
}
function animateVisiblePanel(){
 if(typeof document==='undefined'||document.body.classList.contains('auth-locked'))return;
 const active=document.querySelector('[data-panel]:not([hidden])');
 if(!active)return;
 const selector='.panel,.client-card,.metric';
 [...active.querySelectorAll(selector)].filter(card=>!card.parentElement.closest(selector)).forEach((card,i)=>{
  card.style.setProperty('--stagger-index',Math.min(i,10));
  card.classList.remove('stagger-appear');
  void card.offsetWidth;
  card.classList.add('stagger-appear');
 });
}
function showTab(tab){
 const names=['overview','batches','lab','assignments','clients','notifications','settings'];
 if(!names.includes(tab))return;
 document.querySelectorAll('[data-panel]').forEach(panel=>panel.hidden=panel.id!==tab);
 document.querySelectorAll('[data-tab]').forEach(button=>{
  if(button.dataset.tab===tab)button.setAttribute('aria-current','page');
  else button.removeAttribute('aria-current');
 });
 closeOwnerMenu();
 window.scrollTo({top:0,left:0,behavior:'instant'});
 document.documentElement.scrollTop=0;

 animateVisiblePanel();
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
  if(counts.some(n=>!Number.isSafeInteger(n)||n<0||n>1000)||
   (!empty&&(counts[0]<1||counts.slice(1).reduce((a,b)=>a+b,0)!==counts[0]||
    counts[2]>1||(value.state==='disabled'&&counts[2]!==0))))
   throw Error('Untrusted overnight status');
  const title=document.createElement('h3');
  title.textContent='Overnight assignment 8018';
  const detail=document.createElement('p');
  detail.className='description';
  const state=value.state==='disabled'?'Safely disabled':
   value.state==='not-registered'?'Not registered':'Protected checkpoint enabled';
  detail.textContent='Assignment 8018, '+state+', '+counts[1]+' queued, '+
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

async function refresh(animate=false){
 const startedEpoch=authEpoch;
 const button=$('refresh');
 if(button.disabled||!authState().signedIn)return;
 button.disabled=true;button.classList.add('refreshing');
 try{
  const live=normalizeSnapshot(await fetchOwnerSnapshot());
  if(startedEpoch!==authEpoch||!authState().signedIn)return;
  currentMode='live';
  ownerAllowed=true;
  $('draft-submit').disabled=false;
  $('draft-refresh').disabled=false;
  $('draft-feedback').textContent='Private inbox ready. Saving a draft never runs an assignment.';
  const initialReveal=document.body.classList.contains('auth-locked');
  await loadBatchDetails(false);
  if(startedEpoch!==authEpoch||!authState().signedIn)return;
  render(live);
  setOwnerView(true);
  void loadOvernightOwnerStatus();
  if((animate||initialReveal)&&startedEpoch===authEpoch)animateVisiblePanel();
  void loadEngineeringDiagnostics();
  void loadNotificationCenter();
  void loadPushVerification();
  await loadDrafts();
  await loadApprovalReviews();
 }catch{
  if(startedEpoch!==authEpoch)return;
  // A transient network failure must not erase a valid remembered owner session.
  // Keep private data hidden and require a fresh authorized status response.
  clearProtectedView('PRIVATE STATUS LOCKED · Live progress unavailable. Sign in again to verify access.');
  if(!authState().signedIn){
    setOwnerView(false);
  }
 }finally{button.disabled=false;button.classList.remove('refreshing')}
}

async function loadBatchDetails(renderAfter=true){
 if(!ownerAllowed)return;
 const epoch=authEpoch;
 try{
  const details=await getOwnerBatchDetails();
  if(!ownerAllowed||epoch!==authEpoch)return;
  batchDetails=details;
  if(renderAfter)render(snapshot);
 }catch{if(epoch===authEpoch)batchDetails=[]}
}
const activeStatusFilters=new Map();
function clearStatusFilter(track){
 activeStatusFilters.delete(track);
 document.querySelectorAll('.metric-action[data-track="'+track+'"]').forEach(tile=>tile.setAttribute('aria-pressed','false'));
 const scope=track==='engineering'?'lab':'batches';
 const target=$(scope+'-filter-feedback');
 target.hidden=true;
 document.querySelectorAll('#'+(scope==='lab'?'lab-list':'batch-list')+' .batch-card').forEach(card=>{
  card.hidden=false;
  card.querySelectorAll('.task-row').forEach(row=>row.hidden=false);
 });
}
function focusAssignmentStatus(kind,track,selectedBatch=null,navigate=true){
 if(!Object.hasOwn(statusNames,kind))return;
 const scope=track==='engineering'?'lab':'batches';
 if(navigate&&$(scope).hidden)showTab(scope);
 clearStatusFilter(track);
 activeStatusFilters.set(track,{kind,selectedBatch});
 document.querySelectorAll('.metric-action[data-track="'+track+'"]').forEach(tile=>tile.setAttribute('aria-pressed',String(tile.dataset.kind===kind)));
 const cards=[...document.querySelectorAll('#'+(scope==='lab'?'lab-list':'batch-list')+' .batch-card')];
 const applicable=selectedBatch?cards.filter(card=>card.dataset.batchId===selectedBatch):cards;
 for(const card of cards){
  card.hidden=!applicable.includes(card)||!Number(card.querySelector('[data-status-filter="'+kind+'"] strong')?.textContent||0);
 }
 for(const card of applicable.filter(c=>!c.hidden)){
  const details=card.querySelector('.batch-details');
  if(details)details.open=true;
  card.querySelectorAll('.task-row').forEach(row=>row.hidden=row.dataset.kind!==kind);
 }
 const feedback=$(scope+'-filter-feedback');
 const count=applicable.filter(c=>!c.hidden).length;
 feedback.hidden=false;
 feedback.querySelector('span').textContent=count?
  'Showing '+statusNames[kind].toLowerCase()+' assignments across '+count+' batch'+(count===1?'':'es')+'.':
  'There are no '+statusNames[kind].toLowerCase()+' assignments in this selection.';

}
async function loadNotificationCenter(){
 if(!ownerAllowed)return;
 const epoch=authEpoch;
 try{
  const list=await loadNotifications();
  if(!ownerAllowed||epoch!==authEpoch)return;
  notifications=list;
  const previouslyOpen=new Set([...document.querySelectorAll('.notification-row[data-notice-id]')].filter(row=>row.querySelector('details[open]')).map(row=>row.dataset.noticeId));
  const unread=list.filter(x=>!x.read).length;
  $('notification-count').hidden=!unread;
  $('notification-count').textContent=unread>99?'99+':String(unread);
  if('setAppBadge' in navigator){
   try{if(unread)await navigator.setAppBadge(unread);else await navigator.clearAppBadge()}catch{}
  }
  $('notifications-list').innerHTML=list.length?list.map(x=>'<article class="notification-row" data-notice-id="'+escapeHtml(x.id)+'" data-read="'+x.read+'"><div class="notification-heading"><h3>'+escapeHtml(x.title)+'</h3><span class="notice-category" data-category="'+escapeHtml(x.category)+'">'+escapeHtml(x.category)+'</span></div><p>'+escapeHtml(x.message)+'</p><p class="fine">'+escapeHtml(dateTime(x.createdAt))+'</p>'+notificationReport(x)+'</article>').join(''):'<div class="panel"><p>No notifications yet.</p></div>';
  for(const row of document.querySelectorAll('.notification-row[data-notice-id]'))if(previouslyOpen.has(row.dataset.noticeId)){const details=row.querySelector('details');if(details)details.open=true;}
 }catch{
  if(epoch!==authEpoch)return;
  $('notifications-list').textContent='Unable to retrieve private notifications.';
 }
}
async function loadPushVerification(){
 if(!ownerAllowed||!authState().signedIn)return;
 const field=$('push-test-status'),confirm=$('confirm-push-observed');
 if(!field||!confirm)return;
 const epoch=authEpoch;
 try{
  const result=await ownerAuthorizedRpc('alpha_v2_command_center_push_status');
  if(epoch!==authEpoch||!ownerAllowed)return;
  if(result?.version!==1||!Number.isSafeInteger(result.registeredDevices)||result.registeredDevices<0)throw Error('Invalid private push status');
  const test=result.lastTestAt?Date.parse(result.lastTestAt):NaN;
  const provider=result.lastProviderAcceptedAt?Date.parse(result.lastProviderAcceptedAt):NaN;
  const observed=result.lastOwnerObservedAt?Date.parse(result.lastOwnerObservedAt):NaN;
  const hasRecentTest=Number.isFinite(test)&&Date.now()-test<3600000&&Date.now()>=test;
  const accepted=hasRecentTest&&Number.isFinite(provider)&&provider>=test;
  const confirmed=accepted&&Number.isFinite(observed)&&observed>=test;
  confirm.disabled=!accepted||confirmed;
  field.textContent=confirmed?'Owner observed the iPhone notification on '+dateTime(result.lastOwnerObservedAt)+'.':
   accepted?'Push provider accepted a recent test. Confirm only if iOS actually displayed it.':
   hasRecentTest?'A recent push test was requested but provider acceptance is not recorded.':
   result.registeredDevices?'Device registered. No recent accepted test or iPhone observation recorded.':
   'No owner push device is registered.';
 }catch{if(epoch===authEpoch){confirm.disabled=true;field.textContent='Private push verification status unavailable.'}}
}
async function loadEngineeringDiagnostics(){
 if(!ownerAllowed)return;
 const epoch=authEpoch;
 const target=$('lab-diagnostics');
 if(!target)return;
 try{
  const details=await getEngineeringFailureDetails();
  if(!ownerAllowed||epoch!==authEpoch)return;
  target.innerHTML=details.length?details.map(f=>
   '<article class="panel"><div class="batch-head"><h3 class="batch-title">Test '+escapeHtml(f.testId)+'</h3><span class="chip" data-status="blocked">Blocked</span></div>'+
   '<p class="diagnostic-reason">'+escapeHtml(f.reason)+'</p>'+
   '<p class="fine">Original audit receipt '+escapeHtml(f.originalId)+' · Not published</p></article>'
  ).join(''):'<div class="panel"><p>No blocked engineering tests.</p></div>';
 }catch{
  if(epoch!==authEpoch)return;
  target.textContent='Diagnostics unavailable. Private owner access required.';
 }
}
function renderApprovalReviews(){
 const root=$('approval-list');if(!root)return;
 if(!ownerAllowed){root.textContent='';return;}
 if(!draftItems.length){root.innerHTML='<article class="panel"><p>Save an assignment draft to prepare an independent approval review.</p></article>';return;}
 const newest=new Map();
 for(const review of approvalReviews)if(!newest.has(review.draftId))newest.set(review.draftId,review);
 root.innerHTML=draftItems.filter(d=>d.status==='draft').map(d=>{
  const review=newest.get(d.id);
  return '<article class="panel approval-card"><div class="batch-head"><div class="batch-title">'+escapeHtml(d.title)+'</div><span class="chip">'+escapeHtml(review?.decision?.replaceAll('_',' ')||'Needs review')+'</span></div>'+
  '<p class="fine">'+escapeHtml(CLIENTS.find(c=>c.id===d.client)?.name||'Client')+' · Review does not release execution</p>'+
  '<div class="approval-choices"><button type="button" class="secondary-button" data-review-id="'+escapeHtml(d.id)+'" data-review-decision="needs_review">Needs review</button>'+
  '<button type="button" class="secondary-button" data-review-id="'+escapeHtml(d.id)+'" data-review-decision="revision_requested">Request revision</button>'+
  '<button type="button" class="secondary-button" data-review-id="'+escapeHtml(d.id)+'" data-review-decision="ready_for_independent_authorization">Ready for signed authorization</button></div></article>';
 }).join('')||'<article class="panel"><p>No editable drafts awaiting owner review.</p></article>';
}
async function loadApprovalReviews(){
 if(!ownerAllowed)return;
 const epoch=authEpoch;
 try{
  const reviews=await getOwnerApprovalReviews();
  if(!ownerAllowed||epoch!==authEpoch)return;
  approvalReviews=reviews;renderApprovalReviews();
 }catch{if(epoch===authEpoch)$('approval-feedback').textContent='Approval history unavailable. No execution was started.';}
}
function renderDrafts(drafts){
 if(!ownerAllowed){$('draft-list').textContent='';return;}
 draftItems=drafts;
 renderApprovalReviews();
 $('draft-list').innerHTML=drafts.length?drafts.map(d=>{
  const title=escapeHtml(String(d.title??'')),client=CLIENTS.find(x=>x.id===d.client)?.name??'Client';
  return '<article class="panel draft-card"><div class="batch-head"><div class="batch-title">'+title+'</div><span class="chip">Draft only</span></div>'+
   '<p>'+escapeHtml(client)+' · '+escapeHtml(String(d.createdAt??''))+'</p><details><summary>View instructions</summary><p class="draft-details">'+escapeHtml(String(d.instructions??''))+'</p></details><button type="button" class="secondary-button draft-edit-button" data-edit-id="'+escapeHtml(String(d.id??''))+'">Edit draft</button></article>';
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
 $('draft-form').addEventListener('submit',async event=>{
   event.preventDefault();
   const button=$('draft-submit'),feedback=$('draft-feedback');
   if(!ownerAllowed||!authState().signedIn){feedback.textContent='Owner sign in is required.';return;}
   const requestId=draftRequestId??crypto.randomUUID();
   if(!editingDraftId)draftRequestId=requestId;
   button.disabled=true;feedback.textContent=editingDraftId?'Updating private draft…':'Saving private draft…';
   try{
     const reference=$('draft-evidence-link').value.trim();
     if(reference){
      const parsed=new URL(reference);
      if(parsed.protocol!=='https:'||reference.length>600)throw Error('Evidence link must use HTTPS and be under 600 characters.');
     }
     const instructions=$('draft-instructions').value.trim();
     const suffix=reference?'\nScreenshot reference: '+reference:'';
     if(instructions.length+suffix.length>4000)throw Error('Instructions and screenshot reference exceed the 4000-character limit.');
     const info={client:$('draft-client').value,title:$('draft-title').value,instructions:instructions+suffix};
     if(editingDraftId)await updateOwnerDraft({id:editingDraftId,...info});
     else await createOwnerDraft({requestId,...info});
     editingDraftId=null;draftRequestId=null;
     $('draft-submit').textContent='Save private assignment draft';
     $('draft-cancel-edit').hidden=true;
     $('draft-title').value='';$('draft-instructions').value='';$('draft-evidence-link').value='';
     feedback.textContent='Draft saved privately. Nothing was approved, executed or released.';
     await loadDrafts();
   }catch(error){feedback.textContent=error.message;}
   finally{button.disabled=!ownerAllowed}
 });
 for(const id of ['draft-client','draft-title','draft-instructions','draft-evidence-link'])$(id).addEventListener('input',()=>{draftRequestId=null});
 $('draft-refresh').addEventListener('click',()=>void loadDrafts());
 $('draft-list').addEventListener('click',event=>{
   if(!ownerAllowed)return;
   const element=event.target;
   if(!(element instanceof Element))return;
   const button=element.closest('button[data-edit-id]');
   if(!button)return;
   const draft=draftItems.find(x=>x.id===button.dataset.editId&&x.status==='draft');
   if(!draft||!CLIENTS.some(x=>x.id===draft.client))return;
   editingDraftId=draft.id;draftRequestId=null;
   $('draft-client').value=draft.client;
   $('draft-title').value=draft.title;
   $('draft-instructions').value=draft.instructions;
   $('draft-evidence-link').value='';
   $('draft-submit').textContent='Save draft changes';
   $('draft-cancel-edit').hidden=false;
   $('draft-feedback').textContent='Editing draft. Changes remain private until saved.';
   $('draft-form').scrollIntoView({behavior:'smooth',block:'start'});
 });
 $('approval-list').addEventListener('click',async event=>{
  const button=event.target instanceof Element?event.target.closest('[data-review-id]'):null;
  if(!button||!ownerAllowed||!authState().signedIn)return;
  const draft=draftItems.find(x=>x.id===button.dataset.reviewId&&x.status==='draft');
  if(!draft)return;
  button.disabled=true;
  $('approval-feedback').textContent='Saving private owner review...';
  try{
   await recordOwnerApprovalReview({draftId:draft.id,decision:button.dataset.reviewDecision});
   $('approval-feedback').textContent='Review saved. No assignment was signed, launched or deployed.';
   await loadApprovalReviews();
  }catch(error){$('approval-feedback').textContent=error.message;}
  finally{button.disabled=false;}
 });
 $('draft-cancel-edit').addEventListener('click',()=>{
   editingDraftId=null;draftRequestId=null;
   $('draft-title').value='';$('draft-instructions').value='';$('draft-evidence-link').value='';
   $('draft-submit').textContent='Save private assignment draft';
   $('draft-cancel-edit').hidden=true;
   $('draft-feedback').textContent='Editing canceled. Existing draft unchanged.';
 });
 $('login-form').addEventListener('submit',async event=>{
   event.preventDefault();
   const button=$('login-submit'),feedback=$('login-feedback');
   button.disabled=true;feedback.textContent='Verifying owner account…';
   try{
     await loginOwner($('login-email').value,$('login-password').value);
     authEpoch++;
     $('login-password').value='';
     feedback.textContent='Checking owner authorization…';
     await refresh();
     if(!ownerAllowed)throw Error('Unable to verify owner authorization.');
     feedback.textContent='';
   }catch(error){logoutOwner();clearProtectedView();feedback.textContent=error.message}
   finally{button.disabled=false}
 });
 $('logout').addEventListener('click',()=>{
   authEpoch++;logoutOwner();clearProtectedView('Signed out. Sample status only.');
   setOwnerView(false);
 });
 document.querySelectorAll('[data-tab]').forEach(b=>b.addEventListener('click',()=>showTab(b.dataset.tab)));
 $('refresh').addEventListener('click',()=>{closeOwnerMenu();void refresh(true)});
 $('menu-toggle').addEventListener('click',toggleOwnerMenu);
 $('menu-backdrop').addEventListener('click',closeOwnerMenu);
 window.addEventListener('scroll',closeOwnerMenu,{passive:true});
 document.addEventListener('touchmove',event=>{if(!event.target.closest?.('#owner-menu'))closeOwnerMenu()},{passive:true});
 document.addEventListener('wheel',event=>{if(!event.target.closest?.('#owner-menu'))closeOwnerMenu()},{passive:true});
 document.addEventListener('keydown',event=>{if(event.key==='Escape')closeOwnerMenu()});
 $('notification-toggle').addEventListener('click',()=>{closeOwnerMenu();showTab('notifications')});
 document.addEventListener('click',event=>{
  const el=event.target instanceof Element?event.target.closest('[data-status-filter]'):null;
  if(!el||!ownerAllowed)return;
  focusAssignmentStatus(el.dataset.statusFilter,el.dataset.track||batchTrack(el.dataset.batchFilter||'001'),el.dataset.batchFilter||null);
 });
 document.addEventListener('click',event=>{
  const el=event.target instanceof Element?event.target.closest('[data-reset-status]'):null;
  if(!el||!ownerAllowed)return;
  clearStatusFilter(el.dataset.resetStatus);
 });
 document.addEventListener('click',async event=>{
  const button=event.target.closest?.('[data-copy-report]');
  if(!button||!ownerAllowed)return;
  try{await navigator.clipboard.writeText(button.dataset.copyReport);button.nextElementSibling.textContent='Copied.'}catch{button.nextElementSibling.textContent='Copy unavailable. Select the report text instead.'}
 });
 $('notification-mark-read').addEventListener('click',async()=>{
  if(!ownerAllowed)return;
  try{await markNotificationsRead();await loadNotificationCenter()}catch{$('notifications-list').textContent='Unable to mark notifications read.'}
 });
 const updatePushPermission=()=>{const p=window.Notification?.permission||'unavailable';$('push-permission').textContent=p.charAt(0).toUpperCase()+p.slice(1);};
 const registerPushDevice=async()=>{const button=$('enable-notifications');if(button.disabled||!ownerAllowed)return;button.disabled=true;
  try{$('push-feedback').textContent='Registering…';const result=await enableDeviceNotifications();updatePushPermission();const registered=result==='Device registered successfully.';
   $('test-notifications').disabled=!registered;$('push-feedback').textContent=registered?'Registered':result;button.textContent=registered?'Refresh this device registration':'Enable Notifications';}
  catch(e){$('push-feedback').textContent=e.message;updatePushPermission();button.textContent='Enable Notifications';$('test-notifications').disabled=true;}
  finally{button.disabled=false}
 };
 $('enable-notifications').addEventListener('click',registerPushDevice);
 $('confirm-push-observed').addEventListener('click',async()=>{
  const button=$('confirm-push-observed');
  if(button.disabled||!ownerAllowed||!authState().signedIn)return;
  button.disabled=true;
  $('push-test-status').textContent='Recording your iPhone observation...';
  try{
   const {subscription}=await getDevicePushSubscription();
   if(!subscription?.endpoint)throw Error('This device has no push subscription.');
   const result=await ownerAuthorizedRpc('alpha_v2_command_center_confirm_push_observed',{p_endpoint:subscription.endpoint});
   if(result?.confirmed!==true||result?.method!=='owner_manual_observation')throw Error('Owner observation could not be verified.');
   await loadPushVerification();
  }catch(error){$('push-test-status').textContent=error.message;}
 });
 $('test-notifications').addEventListener('click',async()=>{
  const button=$('test-notifications');
  if(button.disabled||!ownerAllowed||!authState().signedIn)return;
  button.disabled=true;
  $('push-feedback').textContent='Requesting private test notification...';
  try{$('push-feedback').textContent=await sendDeviceTest();await loadPushVerification();}
  catch(error){$('push-feedback').textContent=error.message;}
  finally{button.disabled=!ownerAllowed;}
 });

 updatePushPermission();
 wireTactileFeedback();
 render(snapshot);
 showAuthChecking();
 void restoreOwner().then(async state=>{
  if(!state.signedIn){showOwnerLogin();$('login-feedback').textContent='';return}
  authEpoch++;
  await refresh();
  if(ownerAllowed&&window.Notification?.permission==='granted'&&navigator.serviceWorker){
   void getDevicePushSubscription().then(async ({subscription})=>{if(subscription)await registerPushDevice();else $('push-feedback').textContent='Permission granted. Tap Enable Notifications to reconnect this device.';})
    .catch(error=>{$('test-notifications').disabled=true;$('push-feedback').textContent=error.message;});
  }
  if(!ownerAllowed){showOwnerLogin();$('login-feedback').textContent='Please sign in to continue.';}
 }).catch(()=>{showOwnerLogin();$('login-feedback').textContent='Please sign in to continue.'});
 // Never display saved private records without a fresh owner RPC authorization.
 document.addEventListener('visibilitychange',()=>{if(!document.hidden&&authState().signedIn)void refresh()});
 setInterval(()=>{if(!document.hidden&&authState().signedIn)void refresh()},30000);
 if('serviceWorker' in navigator&&window.isSecureContext)void getActivePushRegistration().catch(error=>{if($('push-feedback'))$('push-feedback').textContent=error.message;});
}
if(typeof document!=='undefined')bootstrap();
