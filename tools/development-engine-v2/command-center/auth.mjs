// Supabase Auth public API integration. Never store passwords, credentials or service keys in source.
const URL='https://zkmpjxqalntloinlaxmh.supabase.co';
const KEY='sb_publishable_1YjbwGtOZGDBxb1_muzAMQ_KB42H8Z_';
let accessToken=null,expiresAt=0,refreshToken=null,restorePromise=null;
const SESSION_KEY='alpha-v2-owner-session-v1';
let persistence=true;
const storage=()=>{try{return typeof localStorage==='undefined'?null:localStorage}catch{return null}};
function persist(){
 const s=storage();
 if(!s||!persistence)return;
 try{if(refreshToken)s.setItem(SESSION_KEY,JSON.stringify({refresh_token:refreshToken,expires_at:expiresAt}));else s.removeItem(SESSION_KEY)}catch{}
}
function acceptSession(value){
 if(typeof value?.access_token!=='string'||typeof value?.refresh_token!=='string'||!Number.isFinite(value?.expires_in)||value.expires_in<=0)
  throw Error('Invalid authentication result.');
 accessToken=value.access_token;
 refreshToken=value.refresh_token;
 expiresAt=Date.now()+Math.max(0,value.expires_in-30)*1000;
 persist();
}
export async function restoreOwner(request=fetch){
 if(restorePromise)return restorePromise;
 if(accessToken&&Date.now()<expiresAt)return authState();
 const s=storage();
 let stored=null;
 try{stored=JSON.parse(s?.getItem(SESSION_KEY)??'null')}catch{}
 if(!stored||typeof stored.refresh_token!=='string'||stored.refresh_token.length<4)return {signedIn:false};
 refreshToken=stored.refresh_token;
 restorePromise=refreshOwner(request).finally(()=>{restorePromise=null});
 return restorePromise;
}
export function setSessionPersistence(enabled){
 persistence=!!enabled;
 if(!persistence){try{storage()?.removeItem(SESSION_KEY)}catch{}}
 else persist();
}
export function authState(){return {signedIn:!!accessToken&&Date.now()<expiresAt,expiresAt};}
export async function loginOwner(email,password,request=fetch){
 if(typeof email!=='string'||!email.includes('@')||typeof password!=='string'||password.length===0)throw Error('Enter your email and password.');
 const response=await request(URL+'/auth/v1/token?grant_type=password',{method:'POST',headers:{apikey:KEY,'Content-Type':'application/json'},body:JSON.stringify({email:email.trim(),password}),cache:'no-store',redirect:'error'});
 if(!response.ok)throw Error('Login could not be verified.');
 const value=await response.json();
 acceptSession(value);
 return authState();
}
export async function refreshOwner(request=fetch){
 if(!refreshToken)throw Error('Sign in required.');
 const response=await request(URL+'/auth/v1/token?grant_type=refresh_token',{method:'POST',headers:{apikey:KEY,'Content-Type':'application/json'},body:JSON.stringify({refresh_token:refreshToken}),cache:'no-store',redirect:'error'});
 if(!response.ok){logoutOwner();throw Error('Session expired. Sign in again.')}
 const value=await response.json();
 acceptSession(value);
 return authState();
}
export function logoutOwner(){accessToken=null;refreshToken=null;expiresAt=0;try{storage()?.removeItem(SESSION_KEY)}catch{}}
export async function fetchOwnerSnapshot(request=fetch){
 if(!accessToken)throw Error('Sign in required.');
 if(Date.now()>=expiresAt)await refreshOwner(request);
 const response=await request(URL+'/rest/v1/rpc/alpha_v2_command_center_status',{method:'POST',headers:{apikey:KEY,Authorization:'Bearer '+accessToken,'Content-Type':'application/json'},body:'{}',cache:'no-store',redirect:'error'});
 if(response.status===401){logoutOwner();throw Error('Session expired. Sign in again.')}
 if(response.status===403){logoutOwner();throw Error('Account is not authorized. Sign in again after owner access is approved.');}
 if(!response.ok)throw Error('Private batch status is unavailable.');
 const value=await response.json();
 if(value===null){logoutOwner();throw Error('Account is not authorized as the Command Center owner.');}
 return value;
}


export async function signupOwner(email,password,request=fetch){
 if(typeof email!=='string'||!email.includes('@')||typeof password!=='string'||password.length<12)throw Error('Use a valid email and a password of at least 12 characters.');
 const response=await request(URL+'/auth/v1/signup',{method:'POST',headers:{apikey:KEY,'Content-Type':'application/json'},body:JSON.stringify({email:email.trim(),password}),cache:'no-store',redirect:'error'});
 if(!response.ok)throw Error('Registration could not be completed. Check account or email settings.');
 return {requested:true};
}
async function ownerDraftRpc(name,payload={},request=fetch){
 if(!['alpha_v2_command_center_create_draft','alpha_v2_command_center_list_drafts','alpha_v2_command_center_failure_details','alpha_v2_command_center_update_draft','alpha_v2_command_center_list_approval_reviews','alpha_v2_command_center_record_approval_review','alpha_v2_command_center_list_notifications','alpha_v2_command_center_mark_notifications_read','alpha_v2_command_center_batch_details','alpha_v2_command_center_register_push','alpha_v2_command_center_push_status','alpha_v2_command_center_confirm_push_observed','alpha_v2_overnight_owner_status'].includes(name))throw Error('Unsupported private action.');
 if(!accessToken)throw Error('Sign in required.');
 if(Date.now()>=expiresAt)await refreshOwner(request);
 const response=await request(URL+'/rest/v1/rpc/'+name,{method:'POST',headers:{apikey:KEY,Authorization:'Bearer '+accessToken,'Content-Type':'application/json'},body:JSON.stringify(payload),cache:'no-store',redirect:'error'});
 if(response.status===401||response.status===403){logoutOwner();throw Error('Private draft access expired or was denied. Sign in again.');}
 if(!response.ok)throw Error('Private draft operation failed.');
 const data=await response.json();
 if(data===null){logoutOwner();throw Error('Owner approval required for private drafts.');}
 return data;
}
export async function createOwnerDraft({requestId,client,title,instructions},request=fetch){
 if(typeof requestId!=='string'||!/^[a-f0-9-]{36}$/i.test(requestId)||!['mike','missy','juan','darcy'].includes(client)||typeof title!=='string'||title.trim().length<3||title.trim().length>120||typeof instructions!=='string'||instructions.trim().length<10||instructions.trim().length>4000)throw Error('Provide a valid client, title and instructions.');
 const result=await ownerDraftRpc('alpha_v2_command_center_create_draft',{p_request_id:requestId,p_client:client,p_title:title.trim(),p_instructions:instructions.trim()},request);
 if(result.status!=='draft'||result.released!==false||typeof result.id!=='string')throw Error('Invalid draft confirmation.');
 return result;
}
export async function listOwnerDrafts(request=fetch){
 const result=await ownerDraftRpc('alpha_v2_command_center_list_drafts',{},request);
 if(result.version!==1||!Array.isArray(result.drafts)||result.drafts.length>50)throw Error('Invalid private drafts response.');
 return result.drafts;
}

export async function getEngineeringFailureDetails(request=fetch){
 const result=await ownerDraftRpc('alpha_v2_command_center_failure_details',{},request);
 if(result.version!==1||!Array.isArray(result.failures)||result.failures.length>50)throw Error('Invalid engineering failure response.');
 return result.failures.map(f=>{
  if(!/^9[0-9]{2}$/.test(f.originalId)||String(8000+Number(f.originalId)-900)!==String(f.testId)||typeof f.reason!=='string'||f.reason.length>240||f.status!=='blocked')throw Error('Untrusted engineering failure record.');
  return Object.freeze({testId:String(f.testId),originalId:f.originalId,reason:f.reason});
 });
}

export async function updateOwnerDraft({id,client,title,instructions},request=fetch){
 if(typeof id!=='string'||!/^[a-f0-9-]{36}$/i.test(id)
  ||!['mike','missy','juan','darcy'].includes(client)
  ||typeof title!=='string'||title.trim().length<3||title.trim().length>120
  ||typeof instructions!=='string'||instructions.trim().length<10||instructions.trim().length>4000)
  throw Error('Provide a valid draft, client, title and instructions.');
 const result=await ownerDraftRpc('alpha_v2_command_center_update_draft',{
  p_id:id,p_client:client,p_title:title.trim(),p_instructions:instructions.trim()
 },request);
 if(result.status!=='draft'||result.released!==false||result.id!==id)
  throw Error('Invalid draft update confirmation.');
 return result;
}

export async function getOwnerApprovalReviews(request=fetch){
 const result=await ownerDraftRpc('alpha_v2_command_center_list_approval_reviews',{},request);
 if(result.version!==1||!Array.isArray(result.reviews)||result.reviews.length>100)throw Error('Invalid owner review history.');
 return result.reviews.filter(r=>typeof r.draftId==='string'&&/^[a-f0-9-]{36}$/i.test(r.draftId));
}
export async function recordOwnerApprovalReview({draftId,decision},request=fetch){
 if(typeof draftId!=='string'||!/^[a-f0-9-]{36}$/i.test(draftId)||!['needs_review','ready_for_independent_authorization','revision_requested'].includes(decision))throw Error('Invalid owner review decision.');
 const result=await ownerDraftRpc('alpha_v2_command_center_record_approval_review',{p_draft_id:draftId,p_decision:decision},request);
 if(result?.released!==false||result?.executionAuthorized!==false||result?.decision!==decision)throw Error('Owner review is not an execution authorization.');
 return result;
}
export async function ownerAuthorizedRpc(name,payload={},request=fetch){return ownerDraftRpc(name,payload,request)}
export async function ownerPushRequest(path,body={},request=fetch){
 if(!accessToken)throw Error('Sign in required.');
 if(Date.now()>=expiresAt)await refreshOwner(request);
 const response=await request(URL+'/functions/v1/alpha-v2-push',{method:'POST',headers:{apikey:KEY,Authorization:'Bearer '+accessToken,'Content-Type':'application/json'},body:JSON.stringify({action:path,...body}),cache:'no-store',redirect:'error'});
 const data=await response.json().catch(()=>({error:'Push service returned an invalid response.'}));
 if(!response.ok)throw Error(typeof data.error==='string'?data.error:'Push service unavailable.');
 return data;
}


export async function getOwnerBatchDetails(){
 const data=await ownerAuthorizedRpc('alpha_v2_command_center_batch_details');
 if(!data||data.version!==1||!Array.isArray(data.batches)||data.batches.length>100)throw Error('Invalid owner batch details');
 return data.batches;
}
