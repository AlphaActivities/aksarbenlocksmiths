// Review-only deterministic Worker Version request builder. No HTTP, credentials,
// provider IDs, deployment, activation or signing. Actual private caller must
// independently verify worker/account/version and obtain a separate signed grant.
import {createHash} from 'node:crypto';
const sha=x=>createHash('sha256').update(x).digest('hex');
const need=x=>{if(!x)throw Error('inactive version request held')};
const uuid=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/;
const expected='99d5cc1c5d762ce3f5bc814d598f4d30fdac8f14cb1c8b5684977382c28ed008';
const source='d39a24009d420f00e1d9bc6b0715f4a326a32069';
export function sealInactiveVersionReview({mode,moduleBytes,baselineVersion}){
 need(mode==='inactive-version-body-review-only'&&Buffer.isBuffer(moduleBytes)&&moduleBytes.length===2961350&&typeof baselineVersion==='string'&&uuid.test(baselineVersion));
 const moduleSha256=sha(moduleBytes);
 const bundleDigest=sha(JSON.stringify([{path:'gateway.js',length:moduleBytes.length,sha256:moduleSha256}]));
 need(bundleDigest===expected);
 // Modern UUID Worker Version API, explicit deploy=false outside this body.
 // Inherit only the three existing bindings from a specific immutable version,
 // never latest. New ALPHA_VISUAL_VERSION is allocated by the provider.
 const body=Buffer.from(JSON.stringify({
  main_module:'gateway.js',compatibility_date:'2026-11-24',compatibility_flags:['nodejs_compat'],usage_model:'standard',
  bindings:[
   {name:'ACCESS_AUD',type:'inherit',version_id:baselineVersion},
   {name:'ALPHA_VISUAL_VERSION',type:'version_metadata'},
   {name:'STAGING_VAPID_KEYS',type:'inherit',version_id:baselineVersion},
   {name:'SUPABASE_ANON_KEY',type:'inherit',version_id:baselineVersion}
  ],
  annotations:{'workers/message':'Review candidate 8019 '+source},
  modules:[{name:'gateway.js',content_type:'application/javascript+module',content_base64:moduleBytes.toString('base64')}]
 }), 'utf8');
 need(body.length<=4100000);
 const summary=Object.freeze({mode,uploadAuthorized:false,executionAuthorized:false,deploy:false,contentType:'application/json',moduleSha256,bundleDigest,bodySha256:sha(body),bodyBytes:body.length});
 // Never serialize the body, print it, or put it in public artifacts.
 // Future protected caller must submit the exact byte Buffer, not recreate
 // a FormData or reserialize JSON, and verify the signed exact byte digest.
 return Object.freeze({summary,copyBody:()=>Buffer.from(body)});
}
