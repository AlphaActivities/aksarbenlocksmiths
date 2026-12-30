// Review-only phase host lifecycle glue. Trusted injected ports are fixture
// contracts; this file never starts a container itself, reads credentials,
// declares authority, or dispatches a workflow. Real ports need separate review.
const need=x=>{if(!x)throw Error('phase host held')};
const H=/^[0-9a-f]{64}$/;
const W=[390,820,1440];
export function makePhaseHostLifecycleReview({mode,verifyLease,start,runRenderer,quarantine,stopAndObserve,verifyClosure,cleanup}){
 need(mode==='disposable-host-lifecycle-review-only'&&[verifyLease,start,runRenderer,quarantine,stopAndObserve,verifyClosure,cleanup].every(f=>typeof f==='function'));
 const attempted=new Set();let beforeClosed=false,busy=false,held=false;
 return async input=>{
  let handle=null,stopped=false,files=null,proof=null,started=false,cleaned=false;
  const {phase,operation,ticket,release}=input??{};
  if(held||busy||!['before','after'].includes(phase)||attempted.has(phase)||(phase==='after'&&!beforeClosed))return Object.freeze({hold:true,retry:false,executionAuthorized:false});
  busy=true;attempted.add(phase);
  try{
   need(operation?.phase===phase&&operation.kind==='capture-phase'&&operation.digest===ticket?.operationDigest&&operation.slot===ticket.slot&&H.test(ticket.planDigest)&&H.test(ticket.grantDigest)&&operation.payload.version===release.version&&operation.payload.commit===release.commit);
   need(await verifyLease(ticket,operation)===true);
   started=true;
   // Protected host port must pre-bind an immutable unique container attempt
   // before launch. Ambiguous start must be reconciled, not repeated.
   handle=await start(input);
   need(handle?.phase===phase&&H.test(handle.containerId)&&handle.operationDigest===operation.digest);
   need(await verifyLease(ticket,operation)===true);
   const run=await runRenderer(handle,input);
   need(run?.exitCode===0&&run.timedOut===false&&run.oomKilled===false);
   // While init still alive, copy only three bounded private files to isolated
   // quarantine; no stdout or artifacts. Bytes are not returned to controller.
   files=await quarantine(handle,input);
   need(Array.isArray(files)&&files.length===3&&files.every((f,i)=>f.width===W[i]&&f.height===1000&&f.bytes instanceof Uint8Array&&f.bytes.byteLength>=57&&f.bytes.byteLength<=operation.payload.maxBytesEach));
   const receipt=await stopAndObserve(handle,input);
   stopped=receipt?.stopped===true;
   need(stopped);
   proof=await verifyClosure({expected:receipt.expected,receipt:receipt.receipt,files});
   need(proof?.verified===true&&proof.closed===true&&proof.phase===phase&&proof.planDigest===ticket.planDigest&&proof.operationDigest===operation.digest&&proof.ledgerSlot===operation.slot&&H.test(proof.proofDigest));
   need(await verifyLease(ticket,operation)===true);
   // No raw provider cleanup proof is inferred from a browser return. This
   // cleanup port must be bounded, independently reconcile exact identity,
   // and destroy both input and quarantine. Copies survive only in trusted memory.
   const copy=files.map(f=>Object.freeze({...f,bytes:Uint8Array.from(f.bytes)}));
   cleaned=await cleanup({handle,input,started,stopped})===true;need(cleaned);
   if(phase==='before')beforeClosed=true;
   return Object.freeze({phase,files:Object.freeze(copy),closure:proof,reviewOnly:true,executionAuthorized:false});
  }catch{
   held=true;return Object.freeze({hold:true,retry:false,executionAuthorized:false});
  }finally{
   // Even an ambiguous launch (handle null) needs intent reconciliation.
   // Cleanup is not a new launch or replay. Unknown terminal outcome stays held.
   if(!cleaned)try{await cleanup({handle,input,started,stopped})}catch{}
   busy=false;
  }
 };
}
