// REVIEW ONLY: injected network fixtures, never reads actual environment or
// invokes a native/global fetch. Primary must review the actual bound transport,
// signed route/intent, reserve control-plane overhead, and compose this safely.
const H=/^[a-f0-9]{64}$/;
const TOKEN=/^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/;
const path='/v1/mike/8019/authorize-operation';
const cap=32768;
const need=v=>{if(!v)throw Error('review host denied')};
const exact=(o,ks)=>o&&Object.keys(o).length===ks.length&&ks.every(k=>Object.hasOwn(o,k));
const result=state=>Object.freeze({state,reviewOnly:true,executionAuthorized:false,activationAuthorized:false,retry:false,hold:true});
function url(raw){
 const u=new URL(raw);
 need(u.protocol==='https:'&&!u.username&&!u.password&&!u.hash&&!u.port);
 return u;
}
async function boundedJSON(res,expected){
 try{
  need(res?.url===expected&&res.redirected===false&&res.status===200&&res.ok===true);
  need(res.headers?.get('content-type')?.split(';')[0].trim()==='application/json'&&!res.headers.get('content-encoding')&&res.body);
  const declared=res.headers.get('content-length');
  need(declared===null||/^([1-9][0-9]{0,4}|0)$/.test(declared)&&Number(declared)<=cap);
  const r=res.body.getReader(),out=new Uint8Array(cap);let n=0,done=false;
  try{while(true){const x=await r.read();if(x.done){done=true;break}
   need(x.value instanceof Uint8Array&&x.value.length<=cap-n);out.set(x.value,n);n+=x.value.length;
  }}finally{if(!done)await r.cancel().catch(()=>{});r.releaseLock()}
  need(declared===null||Number(declared)===n);
  return JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(out.subarray(0,n)));
 }catch{try{await res?.body?.cancel()}catch{}throw Error('review host denied')}
}
export function makeHostOidcClientReview({mode,approved,hostEnvironment,request,observeTransportAdmission}){
 need(mode==='protected-runner-review-only'&&approved&&typeof request==='function'&&typeof observeTransportAdmission==='function');
 // approved is pre-reviewed independent release configuration; in this fixture
 // it is NOT an execution permit. Request origin is not the JWT issuer: GitHub
 // provides the actual token request URL in its host runtime variables.
 need(H.test(approved.runNonce)&&Array.isArray(approved.operationDigests)&&approved.operationDigests.length>0&&approved.operationDigests.length<=256);
 need(approved.operationDigests.every(x=>typeof x==='string'&&H.test(x))&&new Set(approved.operationDigests).size===approved.operationDigests.length);
 const permitted=new Set(approved.operationDigests);
 const runNonce=approved.runNonce;
 const requestUrl=url(hostEnvironment?.ACTIONS_ID_TOKEN_REQUEST_URL);
 const hostOrigin=url(approved.githubRequestOrigin);
 need(hostOrigin.href===hostOrigin.origin+'/'&&requestUrl.origin===hostOrigin.origin&&/(?:^|\.)actions\.githubusercontent\.com$/.test(hostOrigin.hostname)&&!requestUrl.searchParams.has('audience'));
 const requestBearer=hostEnvironment?.ACTIONS_ID_TOKEN_REQUEST_TOKEN;
 need(typeof requestBearer==='string'&&requestBearer.length>=8&&requestBearer.length<=20000&&/^[\x21-\x7e]+$/.test(requestBearer));
 const broker=url(approved.brokerAuthorizeUrl);
 need(broker.pathname===path&&!broker.search&&broker.href===approved.brokerAuthorizeUrl);
 const attempted=new Set();
 return async (hint)=>{
  if(!exact(hint,['operationDigest','runNonce'])||typeof hint.operationDigest!=='string'||!permitted.has(hint.operationDigest)||hint.runNonce!==runNonce)return result('denied');
  const operationDigest=hint.operationDigest;
  if(attempted.has(operationDigest))return result('held_for_reconciliation');
  // In-memory no-retry is defense-in-depth only. Durable one-use claim and
  // JTI/operation replay rejection remain broker responsibility.
  attempted.add(operationDigest);
  const audience='urn:alpha-v2:mike:8019:'+runNonce+':'+operationDigest;
  const endpoint=new URL(requestUrl);
  endpoint.searchParams.append('audience', audience);
  const hintBody=JSON.stringify({operationDigest,runNonce});
  const send=async(kind,uri,method,headers,body)=>{
   const readback=await observeTransportAdmission(Object.freeze({kind,operationDigest,runNonce,method,url:uri,requestBodyBytes:body?Buffer.byteLength(body):0,responseBodyMaxBytes:cap}));
   need(readback===true);
   // No caller-controlled defaults, URL redirects, retries or logging.
   return boundedJSON(await request(uri,{method,headers:{...headers,Accept:'application/json','Accept-Encoding':'identity','Cache-Control':'no-store'},...(body?{body}:{}),redirect:'error',cache:'no-store',signal:AbortSignal.timeout(10000)}),uri);
  };
  try{
   const v=await send('github-oidc-token',endpoint.href,'GET',{Authorization:'Bearer '+requestBearer});
   need((exact(v,['value'])||(exact(v,['count','value'])&&v.count===1))&&typeof v.value==='string'&&v.value.length<=20000&&TOKEN.test(v.value));
   const brokerResult=await send('broker-operation-intake',broker.href,'POST',{Authorization:'Bearer '+v.value,'Content-Type':'application/json'},hintBody);
   const keys=['state','reviewOnly','executionAuthorized','activationAuthorized','retry','hold'];
   need((exact(brokerResult,keys)||exact(brokerResult,[...keys,'receiptDigest']))&&['fixture_mediated','held_for_reconciliation','denied'].includes(brokerResult.state)&&brokerResult.reviewOnly===true&&brokerResult.executionAuthorized===false&&brokerResult.activationAuthorized===false&&brokerResult.retry===false&&brokerResult.hold===true);
   if(brokerResult.state==='fixture_mediated'){
    need(typeof brokerResult.receiptDigest==='string'&&H.test(brokerResult.receiptDigest));
    return Object.freeze({...result('fixture_mediated'),receiptDigest:brokerResult.receiptDigest});
   }
   need(!Object.hasOwn(brokerResult,'receiptDigest'));
   return result(brokerResult.state);
  }catch{return result('held_for_reconciliation')}
 };
}
