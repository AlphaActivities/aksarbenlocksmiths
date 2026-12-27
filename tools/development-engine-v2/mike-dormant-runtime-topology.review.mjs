// Review-only comparison of catalog and binding metadata; no credentials,
// provisioning, network, DDL, deploy, activation, or role switching.
const exact=(o,k)=>o&&typeof o==='object'&&!Array.isArray(o)&&Object.keys(o).length===k.length&&k.every(x=>Object.hasOwn(o,x));
const same=(list,expected)=>Array.isArray(list)&&list.length===expected.length&&new Set(list).size===list.length&&expected.every(x=>list.includes(x));
const roleFunctions=Object.freeze({
 mike_capacity_accounting_review:['record_terminal','settle'],
 mike_capacity_owner_review:['caps','fresh_at','lock_state','lookup','publish_batch','record_terminal','reserve','resume','retire','room','settle','valid_amounts'],
 mike_capacity_reservation_review:['lookup','reserve','resume'],
 mike_capacity_telemetry_review:['publish_batch']
});
const deployment='a092891d-e916-4531-a9fa-cfed63a0d848',version='6160e75f-225a-4690-ae30-0b5c88e61a6e';
const newPorts=Object.freeze({
 MIKE_CAPACITY_TELEMETRY_DB:'mike_capacity_telemetry_review',
 MIKE_CAPACITY_RESERVATION_DB:'mike_capacity_reservation_review',
 MIKE_CAPACITY_ACCOUNTING_DB:'mike_capacity_accounting_review'
});
const oldBindingNames=Object.freeze(['AI','ALPHA_CLOUDFLARE_ACCOUNT','ALPHA_V2_MIKE_EVIDENCE_ENABLED','ALPHA_V2_MIKE_EVIDENCE_REVIEW_CONFIG','ALPHA_V2_MIKE_STANDING_REVIEW_ENABLED','ALPHA_V2_MIKE_STORAGE_DIAGNOSTIC_ENABLED','ALPHA_V2_OVERNIGHT_SERVICE_VISUAL_ENABLED','ALPHA_V2_OVERNIGHT_V4_ENABLED','ALPHA_V2_QUEUE','ALPHA_V2_STANDING_PREVIEW_ENABLED','ALPHA_V2_STANDING_PUBLIC_KEY','ALPHA_VISUAL_ASSETS','ALPHA_VISUAL_BROWSER','CLOUDFLARE_API_TOKEN','GITHUB_APP_ID','GITHUB_APP_INSTALLATION_ID','GITHUB_APP_PRIVATE_KEY','INFERENCE_SMOKE_ENABLED','MIKE_EVIDENCE_DEPLOYMENT_READ_TOKEN','MIKE_EVIDENCE_FINISHER_DB','MIKE_EVIDENCE_GITHUB_READ_TOKEN','MIKE_EVIDENCE_REGISTRAR_DB','MIKE_EVIDENCE_SUPABASE_EMAIL','MIKE_EVIDENCE_SUPABASE_KEY','MIKE_EVIDENCE_SUPABASE_PASSWORD','MIKE_EVIDENCE_SUPABASE_USER_ID','MIKE_GITHUB_PREFLIGHT_ENABLED','QUEUE_SMOKE_ENABLED','WORKERS_FREE_CONFIRMED']);
const expectedTypes=Object.freeze(Object.fromEntries(oldBindingNames.map(n=>[n,
 ['ALPHA_V2_QUEUE','MIKE_EVIDENCE_FINISHER_DB','MIKE_EVIDENCE_REGISTRAR_DB'].includes(n)?'hyperdrive':
 ['CLOUDFLARE_API_TOKEN','GITHUB_APP_PRIVATE_KEY','MIKE_EVIDENCE_DEPLOYMENT_READ_TOKEN','MIKE_EVIDENCE_GITHUB_READ_TOKEN','MIKE_EVIDENCE_SUPABASE_KEY','MIKE_EVIDENCE_SUPABASE_PASSWORD'].includes(n)?'secret_text':
 n==='AI'?'ai':n==='ALPHA_VISUAL_ASSETS'?'service':n==='ALPHA_VISUAL_BROWSER'?'browser':'plain_text'])));
const proof=accepted=>Object.freeze({metadataMatches:accepted,runtimeIdentityVerified:false,bindingValuesVerified:false,executionAuthorized:false,activationAuthorized:false,migrationAuthorized:false});
function bindingsMatch(list,types){
 return Array.isArray(list)&&same(list.map(x=>x?.name),Object.keys(types))&&list.every(x=>exact(x,['name','type'])&&x.type===types[x.name]);
}
export function reviewDormantRuntimeCatalog(input){
 try{
  if(!exact(input,['observedDeployment','observedVersion','bindings','catalog'])||input.observedDeployment!==deployment||input.observedVersion!==version||!bindingsMatch(input.bindings,expectedTypes))return proof(false);
  const c=input.catalog;
  if(!exact(c,['roles','tables','publicExecute','publicSchemaUsage'])||c.publicExecute!==0||c.publicSchemaUsage!==0||!Array.isArray(c.roles)||!same(c.roles.map(x=>x?.name),Object.keys(roleFunctions))||!Array.isArray(c.tables)||!same(c.tables.map(x=>x?.name),['batch','installation_receipt','reservation','state']))return proof(false);
  if(c.roles.some(r=>!exact(r,['name','login','super','bypassRls','inherit','member','functions','directTablePrivileges'])||r.login!==false||r.super!==false||r.bypassRls!==false||r.inherit!==false||!same(r.member,['postgres'])||!same(r.functions,roleFunctions[r.name])||r.directTablePrivileges!==(r.name==='mike_capacity_owner_review'?4:0)))return proof(false);
  if(c.tables.some(t=>!exact(t,['name','rls','forced'])||t.rls!==true||t.forced!==true))return proof(false);
  return proof(true);
 }catch{return proof(false);}
}
// Planning only. The three proposed Hyperdrive bindings must be new, not shared
// with existing ports or each other. Their identities are not provisioned or
// verified by this metadata comparison; actual independent readback is required.
export function reviewProposedCapacityBindingNames(baseline,proposed){
 try{
  if(!reviewDormantRuntimeCatalog(baseline).metadataMatches||!exact(proposed,['bindings','roleAssignments','capacityGate'])||proposed.capacityGate!=='0'||!exact(proposed.roleAssignments,Object.keys(newPorts))||Object.keys(newPorts).some(n=>proposed.roleAssignments[n]!==newPorts[n]))return proof(false);
  const types={...expectedTypes,...Object.fromEntries(Object.keys(newPorts).map(n=>[n,'hyperdrive'])),ALPHA_V2_MIKE_CAPACITY_REVIEW_ENABLED:'plain_text'};
  return proof(bindingsMatch(proposed.bindings,types));
 }catch{return proof(false);}
}
