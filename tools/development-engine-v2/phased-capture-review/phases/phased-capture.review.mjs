// Review-only host integration. No network, Docker, provider effects or authority.
// All effects originate inside the canonical PR48 route controller.
import {createHash} from 'node:crypto';
const need=x=>{if(!x)throw Error('phased capture held')};
const sha=x=>createHash('sha256').update(x).digest('hex');
const digest=x=>sha(JSON.stringify(x));
const hex=x=>typeof x==='string'&&/^[0-9a-f]{64}$/.test(x);
const widths=[390,820,1440];
const imageCopy=x=>({ ...x,files:x.files.map(f=>({...f,bytes:Uint8Array.from(f.bytes)}))});
export function makePhasedCaptureEffectsReview({plan,effects,runPhase,verifyClosure,decodePng,verifyEffectTicket,takeCaptureInputs}){
 need([runPhase,verifyClosure,decodePng,verifyEffectTicket].every(f=>typeof f==='function'));
 need(takeCaptureInputs===undefined||typeof takeCaptureInputs==='function');
 const p=JSON.parse(plan.canonical);
 need(digest(p)===plan.digest&&p.mode==='disposable-route-review-only'&&p.assignment==='8019'&&p.executionAuthorized===false);
 let next=0, busy=false, held=false;
 const assetMaps={before:new Map(),after:new Map()},captured=new Map();
 const out={};
 for(const kind of new Set(p.ops.map(o=>o.kind)))out[kind]=async(op,ticket,observed)=>{
  need(!held&&!busy);busy=true;
  try{
   const expected=p.ops[next];
   need(expected&&expected.kind===kind&&digest(expected)===digest(op)&&ticket.planDigest===plan.digest&&ticket.grantDigest===p.grantDigest&&ticket.slot===op.slot&&ticket.operationDigest===op.digest&&digest(ticket.budget)===digest(op.budget));
   // Trusted lease check must independently verify this reservation and prior terminal,
   // never reserve again. Without the canonical controller, no live authority exists.
   need(observed?.status==='persistent-reservation-observed'&&observed.planDigest===ticket.planDigest&&observed.operationDigest===op.digest&&observed.slot===op.slot&&observed.hold===true);
   need(await verifyEffectTicket(ticket,expected,observed)===true);
   const phase=op.phase,map=assetMaps[phase];
   let result;
   if(kind==='asset-read'){
    result=await effects[kind](op,ticket,observed);
    const {path,length,sha256}=op.payload;
    if(takeCaptureInputs){
     // Latest PR48 split asset adapter stores actual bytes privately, returns metadata.
     need(result?.path===path&&result.length===length&&result.sha256===sha256);
    }else{
     // Standalone fixture fallback only; not a second real asset call.
     need(result?.bytes instanceof Uint8Array&&!map.has(path)&&result.bytes.byteLength===length&&sha(result.bytes)===sha256);
     map.set(path,Uint8Array.from(result.bytes));
    }
    result={path,length,sha256}; // do not forward bytes to terminal observer/log
   }else if(kind==='capture-phase'){
    need(!captured.has(phase)&&digest(op.payload.widths)===digest(widths)&&(phase==='before'||captured.has('before')));
    const release=p.releases[phase];
    if(takeCaptureInputs){
     const x=await takeCaptureInputs(op,ticket,observed);
     need(x?.reviewOnly===true&&x.executionAuthorized===false&&x.release?.version===release.version&&x.release.commit===release.commit&&x.release.releaseDigest===release.releaseDigest&&x.release.manifestDigest===release.manifestDigest&&typeof x.readAsset==='function');
     for(const a of release.assets){const f=x.readAsset(a.path);need(f?.body instanceof Uint8Array&&!map.has(a.path));map.set(a.path,Uint8Array.from(f.body))}
    }
    need(map.size===release.assets.length&&release.assets.every(a=>map.has(a.path)&&map.get(a.path).byteLength===a.length&&sha(map.get(a.path))===a.sha256));
    // The renderer gets exactly one phase. Defensively copy the bounded map.
    const raw=await runPhase(Object.freeze({phase,release:Object.freeze({...release}),operation:op,ticket,assets:release.assets.map(a=>({path:a.path,bytes:Uint8Array.from(map.get(a.path))}))}));
    need(raw?.phase===phase&&Array.isArray(raw.files)&&raw.files.length===3&&new Set(raw.files.map(x=>x.width)).size===3);
    const files=[];
    for(const width of widths){
     const f=raw.files.find(x=>x.width===width);
     need(f?.bytes instanceof Uint8Array&&f.bytes.byteLength>=57&&f.bytes.byteLength<=op.payload.maxBytesEach);
     const bytes=Uint8Array.from(f.bytes),px=await decodePng(bytes);
     need(px?.complete===true&&px.decoded===true&&px.width===width&&px.height===1000&&hex(px.pixelDigest));
     files.push({width,height:1000,bytes,sha256:sha(bytes),pixelDigest:px.pixelDigest});
    }
    const meta=files.map(f=>({width:f.width,height:f.height,byteLength:f.bytes.byteLength,sha256:f.sha256,pixelDigest:f.pixelDigest}));
    const closure=await verifyClosure({operation:op,ticket,captures:meta}); // independent host observation, not renderer output
    need(closure?.verified===true&&closure.closed===true&&closure.planDigest===plan.digest&&closure.grantDigest===p.grantDigest&&closure.runNonce===p.nonce&&closure.version===release.version&&closure.commit===release.commit&&closure.releaseDigest===release.releaseDigest&&closure.manifestDigest===release.manifestDigest&&closure.phase===phase&&closure.operationDigest===op.digest&&closure.ledgerSlot===op.slot&&hex(closure.proofDigest)&&(!captured.has('before')||closure.proofDigest!==captured.get('before').closureProofDigest)&&digest(closure.captures)===digest(meta));
    result={phase,planDigest:plan.digest,operationDigest:op.digest,ledgerSlot:op.slot,closureProofDigest:closure.proofDigest,files:files.map(f=>({...f,proofDigest:digest({closureProofDigest:closure.proofDigest,width:f.width,height:f.height,length:f.bytes.byteLength,sha256:f.sha256,pixelDigest:f.pixelDigest})}))};
    captured.set(phase,imageCopy(result));
    // Do NOT return image bytes to controller terminal log or receipt.
    result={phase,planDigest:plan.digest,operationDigest:op.digest,ledgerSlot:op.slot,closureProofDigest:closure.proofDigest,captures:meta};
   }else{
    need(typeof effects[kind]==='function');
    if(kind==='staging-promotion')need(captured.has('before')&&!captured.has('after'));
    if(kind==='private-create'||kind==='private-read')need(captured.has(phase));
    result=await effects[kind](op,ticket,observed);
   }
   next++;return result;
  }catch(e){held=true;assetMaps.before.clear();assetMaps.after.clear();captured.clear();throw Error('phased capture held')}
  finally{busy=false}
 };
 return Object.freeze({effects:Object.freeze(out),getCapturedPhase(phase){need(!held&&captured.has(phase));return imageCopy(captured.get(phase))},reviewOnly:true,executionAuthorized:false});
}
