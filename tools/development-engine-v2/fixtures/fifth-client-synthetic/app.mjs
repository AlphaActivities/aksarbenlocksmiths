// All records are deliberately fictional. No network, database or client integration.
const demoLeads=Object.freeze([
 {name:'Sample Contact 01',service:'Website enquiry',status:'New',source:'Website',when:'Today'},
 {name:'Sample Contact 02',service:'Estimate request',status:'Follow up',source:'Referral',when:'Yesterday'},
 {name:'Sample Contact 03',service:'Project consultation',status:'In progress',source:'Website',when:'This week'},
 {name:'Sample Contact 04',service:'Callback request',status:'New',source:'Search',when:'This week'}
]);
export function escapeHtml(value){
 return String(value).replace(/[&<>"']/g,function(ch){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]});
}
export function demoData(){return demoLeads.map(x=>({...x}));}
function heading(title,subtitle){
 return '<div class="section-header"><div><h2>'+escapeHtml(title)+'</h2><p>'+escapeHtml(subtitle)+'</p></div></div>';
}
function status(value){
 const className=value==='New'?'new':value==='Follow up'?'pending':'';
 return '<span class="status '+className+'">'+escapeHtml(value)+'</span>';
}
function statCard(title,value,foot){
 return '<article class="card"><div class="card-label">'+escapeHtml(title)+'</div><div class="card-value">'+escapeHtml(value)+'</div><div class="card-foot">'+escapeHtml(foot)+'</div></article>';
}
function overview(){
 const rows=demoLeads.map(x=>'<tr><td><strong>'+escapeHtml(x.name)+'</strong><small>'+escapeHtml(x.service)+'</small></td><td>'+status(x.status)+'</td><td>'+escapeHtml(x.source)+'</td><td>'+escapeHtml(x.when)+'</td></tr>').join('');
 return heading('Your business at a glance','A synthetic CRM interface based on reusable agency patterns')+
 '<section class="grid" aria-label="Example performance metrics">'+
 statCard('New leads','12','Fictional sample metric')+
 statCard('Follow ups','4','Fictional sample metric')+
 statCard('Booked calls','7','Fictional sample metric')+
 statCard('Response rate','92%','Fictional sample metric')+
 '</section><div class="content-grid">'+
 '<section class="panel" aria-label="Recent sample enquiries"><div class="panel-heading"><h2>Recent enquiries</h2><small>Sample records</small></div>'+
 '<div class="table-wrap"><table><thead><tr><th scope="col">Contact</th><th scope="col">Status</th><th scope="col">Source</th><th scope="col">Received</th></tr></thead><tbody>'+rows+'</tbody></table></div></section>'+
 '<section class="panel" aria-label="Example activity"><div class="panel-heading"><h2>Activity</h2><small>Demo only</small></div><div class="timeline">'+
 '<div class="timeline-item"><span class="dot" aria-hidden="true"></span><div><strong>New lead received</strong><p>Example website inquiry entered the sample pipeline.</p></div></div>'+
 '<div class="timeline-item"><span class="dot" aria-hidden="true"></span><div><strong>Follow up scheduled</strong><p>Example contact queued for a callback.</p></div></div>'+
 '<div class="timeline-item"><span class="dot" aria-hidden="true"></span><div><strong>Consultation booked</strong><p>Example calendar item created for the preview.</p></div></div>'+
 '</div></section></div>';
}
function leads(){
 const cards=demoLeads.map(x=>'<article class="card"><h3 class="lead-title">'+escapeHtml(x.name)+'</h3><p class="lead-detail">'+escapeHtml(x.service)+' · '+escapeHtml(x.source)+'</p><div class="lead-footer">'+status(x.status)+'<small>'+escapeHtml(x.when)+'</small></div></article>').join('');
 return heading('Lead pipeline','All four contact records are fictional and local to this preview')+
 '<section class="list-grid" aria-label="Synthetic leads">'+cards+'</section>';
}
function schedule(){
 return heading('Upcoming schedule','Example activities, not connected to any calendar')+
 '<section class="panel" aria-label="Example appointments">'+
 '<div class="line"><div><strong>Monday, 10:00 AM</strong><p>Sample Contact 01 · Initial consultation</p></div><span class="status new">Planned</span></div>'+
 '<div class="line"><div><strong>Tuesday, 2:30 PM</strong><p>Sample Contact 02 · Follow up</p></div><span class="status pending">Pending</span></div>'+
 '<div class="line"><div><strong>Thursday, 11:15 AM</strong><p>Sample Contact 03 · Project review</p></div><span class="status">Confirmed</span></div>'+
 '</section><p class="empty-note">No messages, notifications or customer records are sent or stored by this demo.</p>';
}
export function renderView(view){
 if(view==='overview')return overview();
 if(view==='leads')return leads();
 if(view==='schedule')return schedule();
 throw new Error('Unrecognized synthetic demo view');
}
export function mountDemo(doc){
 const root=doc.getElementById('app-root');
 const title=doc.getElementById('page-title');
 const buttons=[...doc.querySelectorAll('button[data-view]')];
 if(!root||!title||buttons.length!==3)throw new Error('Demo layout incomplete');
 const titles={overview:'Overview',leads:'Leads',schedule:'Schedule'};
 function select(view){
  if(!Object.hasOwn(titles,view))throw new Error('Unrecognized demo view');
  root.innerHTML=renderView(view);
  title.textContent=titles[view];
  buttons.forEach(b=>{
   if(b.dataset.view===view)b.setAttribute('aria-current','page');
   else b.removeAttribute('aria-current');
  });
 }
 buttons.forEach(b=>b.addEventListener('click',()=>select(b.dataset.view)));
 select('overview');
 return {select};
}
if(typeof document!=='undefined')mountDemo(document);
