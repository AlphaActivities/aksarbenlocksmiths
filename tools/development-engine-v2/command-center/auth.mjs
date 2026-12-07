// Supabase Auth public API integration. Never store passwords, credentials or service keys in source.
const URL='https://zkmpjxqalntloinlaxmh.supabase.co';
const KEY='sb_publishable_1YjbwGtOZGDBxb1_muzAMQ_KB42H8Z_';
let accessToken=null,expiresAt=0,refreshToken=null;
export function authState(){return {signedIn:!!accessToken&&Date.now()<expiresAt,expiresAt};}
export async function loginOwner(email,password,request=fetch){
 if(typeof email!=='string'||!email.includes('@')||typeof password!=='string'||password.length===0)throw Error('Enter your email and password.');
 const response=await request(URL+'/auth/v1/token?grant_type=password',{method:'POST',headers:{apikey:KEY,'Content-Type':'application/json'},body:JSON.stringify({email:email.trim(),password}),cache:'no-store',redirect:'error'});
 if(!response.ok)throw Error('Login could not be verified.');
 const value=await response.json();
 if(typeof value.access_token!=='string'||typeof value.refresh_token!=='string'||!Number.isFinite(value.expires_in))throw Error('Invalid authentication result.');
 accessToken=value.access_token;refreshToken=value.refresh_token;expiresAt=Date.now()+Math.max(0,value.expires_in-30)*1000;
 return authState();
}
export async function refreshOwner(request=fetch){
 if(!refreshToken)throw Error('Sign in required.');
 const response=await request(URL+'/auth/v1/token?grant_type=refresh_token',{method:'POST',headers:{apikey:KEY,'Content-Type':'application/json'},body:JSON.stringify({refresh_token:refreshToken}),cache:'no-store',redirect:'error'});
 if(!response.ok){logoutOwner();throw Error('Session expired. Sign in again.')}
 const value=await response.json();
 accessToken=value.access_token;refreshToken=value.refresh_token;expiresAt=Date.now()+Math.max(0,value.expires_in-30)*1000;
 return authState();
}
export function logoutOwner(){accessToken=null;refreshToken=null;expiresAt=0;}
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
