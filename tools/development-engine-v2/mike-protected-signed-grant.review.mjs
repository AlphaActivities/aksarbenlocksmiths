// Review only. Verify the existing independent Ed25519 signer publication.
// The caller must obtain the signed artifact and current revocation list from
// the protected signer repository, never from an owner-submitted request.
const expectedFingerprint='5bfdd281d8f1eefb0431ac10db3c0a27ffaaa991bf20853a0e62ecae179865aa';
const lifetime=24*60*60*1000;
const scope={
  kind:'alpha-v2-mike-staging-evidence-v1',
  client:'mike',
  repository:'AlphaActivities/aksarbenlocksmiths',
  branch:'preview/cloudflare',
  productionAllowed:false,
  customerDataAccess:false,
  additionalSpendCents:0,
  plans:[
    {assignmentId:'8019',
      before:{commit:'5881856e33b53e849c36d0ba1b9c598ed49f4388',version:'299e989c-7101-4cc1-821a-489c1d0f9954'},
      candidateSha:'d39a24009d420f00e1d9bc6b0715f4a326a32069',browserRunId:48824302190},
    {assignmentId:'8020',
      before:{commit:'d39a24009d420f00e1d9bc6b0715f4a326a32069',predecessorAssignmentId:'8019'},
      candidateSha:'241564f990cfaf22e3fc618830895aa76114dc46',browserRunId:48824302190}
  ]
};
function canonical(value){
  if(Array.isArray(value))return '['+value.map(canonical).join(',')+']';
  if(value && typeof value==='object')return '{'+Object.keys(value).sort()
    .map(k=>JSON.stringify(k)+':'+canonical(value[k])).join(',')+'}';
  return JSON.stringify(value);
}
function bytes64(value){
  if(typeof value!=='string'||value.length>16000||value.length%4!==0||
     !/^[A-Za-z0-9+/]+={0,2}$/.test(value))throw Error('Invalid signer artifact encoding');
  return Uint8Array.from(atob(value),x=>x.charCodeAt(0));
}
export async function verifyProtectedMikeGrant(artifact,revocations,now=Date.now()){
  if(!Number.isSafeInteger(now)||!artifact||typeof artifact!=='object')throw Error('Invalid grant input');
  const spki=bytes64(artifact.publicKeySpki);
  const fingerprint=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',spki)))
    .map(b=>b.toString(16).padStart(2,'0')).join('');
  if(fingerprint!==expectedFingerprint)throw Error('Signer identity mismatch');
  const key=await crypto.subtle.importKey('spki',spki,{name:'Ed25519'},false,['verify']);
  const manifestBytes=bytes64(artifact.manifest);
  const signature=bytes64(artifact.signature);
  if(signature.byteLength!==64||
     !await crypto.subtle.verify('Ed25519',key,signature,manifestBytes))throw Error('Invalid protected signature');
  const manifest=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(manifestBytes));
  const {grantId,validFrom,expiresAt,...candidate}=manifest;
  if(canonical(candidate)!==canonical(scope))throw Error('Protected grant scope mismatch');
  if(typeof grantId!=='string'||!/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(grantId)||
     !Number.isSafeInteger(validFrom)||!Number.isSafeInteger(expiresAt)||
     expiresAt-validFrom!==lifetime||now<validFrom||now>=expiresAt)throw Error('Grant expired or invalid');
  if(revocations?.version!==1||!Array.isArray(revocations.revokedIds)||
     revocations.revokedIds.some(id=>typeof id!=='string')||
     revocations.revokedIds.includes(grantId))throw Error('Grant revoked or revocations unavailable');
  const digest=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',manifestBytes)))
    .map(b=>b.toString(16).padStart(2,'0')).join('');
  return Object.freeze({
    grantDigest:digest,verified:true,revoked:false,scope:'mike-private-staging',
    grantId,validFrom,expiresAt,additionalSpend:0,production:false,
    client:'mike',assignmentIds:Object.freeze(['8019','8020'])
  });
}
