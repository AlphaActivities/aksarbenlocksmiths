// Review-only acceptance gate for six browser screenshots. Does not capture,
// upload, complete an assignment or send a notification. Every screenshot
// must already exist in private Supabase storage and be independently attested.
const sizes=Object.freeze([390,820,1440]);
const validSha=s=>typeof s==='string'&&/^[a-f0-9]{64}$/.test(s);
const validCommit=s=>typeof s==='string'&&/^[a-f0-9]{40}$/.test(s);
const validVersion=s=>typeof s==='string'&&/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/.test(s);
const hex=b=>Array.from(b,n=>n.toString(16).padStart(2,'0')).join('');
function validatePngBytes(bytes,expectedWidth){
 if(!(bytes instanceof Uint8Array)||bytes.length<57||bytes.length>16000000)
   throw Error('Screenshot PNG absent or oversized');
 if(![137,80,78,71,13,10,26,10].every((v,i)=>bytes[i]===v))
   throw Error('Invalid screenshot PNG signature');
 const view=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
 if(view.getUint32(8)!==13||view.getUint32(12)!==0x49484452||
    view.getUint32(16)!==expectedWidth||view.getUint32(20)===0)
   throw Error('Incorrect screenshot dimensions');
 let off=8,idat=false,ended=false,closed=false;
 while(off<bytes.length){
  if(bytes.length-off<12)throw Error('Truncated screenshot PNG');
  const length=view.getUint32(off),type=view.getUint32(off+4);
  if(length>bytes.length-off-12)throw Error('Invalid screenshot PNG chunk');
  const end=off+8+length;
  let crc=0xffffffff;
  for(let i=off+4;i<end;i++){
   crc^=bytes[i];
   for(let j=0;j<8;j++)crc=(crc>>>1)^((crc&1)?0xedb88320:0);
  }
  if(((crc^0xffffffff)>>>0)!==view.getUint32(end))
    throw Error('Invalid screenshot PNG CRC');
  if(type===0x49484452&&off!==8)throw Error('Duplicate screenshot PNG header');
  if(type===0x49444154){
    if(closed)throw Error('Noncontiguous screenshot PNG data');
    idat=true;
  }else if(idat)closed=true;
  off=end+4;
  if(type===0x49454e44){
   if(length!==0||!idat||off!==bytes.length)throw Error('Invalid screenshot PNG ending');
   ended=true;break;
  }
 }
 if(!ended)throw Error('Missing screenshot PNG ending');
 // Chunk integrity is necessary, but not enough to prove the compressed
 // pixel stream decodes into a valid screenshot. Decode is delegated to an
 // independently authenticated image service on the private runtime.
 return view.getUint32(20);
}
export function makeMikeSixScreenshotVerifier({storage,authenticateCapture,decodePng}){
 if(typeof storage?.get!=='function'||typeof authenticateCapture!=='function'||
    typeof decodePng!=='function')
  throw Error('Private storage, image decoder and independent capture attestation required');
 return async ({assignmentId,grantDigest,beforeCommit,beforeVersion,
                afterCommit,afterVersion,captures})=>{
  if(assignmentId!=='8019'||!validSha(grantDigest)||
     beforeCommit!=='5881856e33b53e849c36d0ba1b9c598ed49f4388'||
     beforeVersion!=='299e989c-7101-4cc1-821a-489c1d0f9954'||
     afterCommit!=='d39a24009d420f00e1d9bc6b0715f4a326a32069'||
     !validVersion(afterVersion)||!Array.isArray(captures)||captures.length!==6)
    throw Error('Invalid six screenshot acceptance identity');
  const output=[];
  for(const phase of ['before','after']){
   const commit=phase==='before'?beforeCommit:afterCommit;
   const version=phase==='before'?beforeVersion:afterVersion;
   for(const viewport of sizes){
    const key=phase+'/'+commit+'/'+version+'/'+viewport+'.png';
    const rows=captures.filter(c=>c?.phase===phase&&c?.viewport===viewport);
    if(rows.length!==1)throw Error('Missing or duplicated browser screenshot');
    const capture=rows[0];
    if(capture.assignmentId!=='8019'||capture.grantDigest!==grantDigest||
       capture.commit!==commit||capture.version!==version||
       capture.objectKey!==key||!validSha(capture.sha256))
     throw Error('Screenshot identity or storage key mismatch');
    if(await authenticateCapture(capture,Object.freeze({
      assignmentId:'8019',grantDigest,phase,viewport,commit,version,objectKey:key
    }))!==true)throw Error('Screenshot browser attestation failed');
    const obj=await storage.get(key);
    if(!obj||typeof obj.arrayBuffer!=='function')
      throw Error('Private screenshot unavailable');
    const bytes=new Uint8Array(await obj.arrayBuffer());
    const height=validatePngBytes(bytes,viewport);
    const digest=hex(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)));
    if(digest!==capture.sha256)throw Error('Screenshot digest mismatch');
    const decoded=await decodePng(bytes,{phase,viewport,objectKey:key,sha256:digest});
    if(!decoded||decoded.width!==viewport||decoded.height!==height||
       decoded.decoded!==true||decoded.complete!==true||
       !validSha(decoded.pixelDigest))
      throw Error('Screenshot pixel decode required');
    output.push(Object.freeze({phase,viewport,commit,version,
      objectKey:key,sha256:digest,pixelDigest:decoded.pixelDigest,height}));
   }
  }
  // Compare reconstructed pixels, not PNG bytes. The same screenshot can
  // have different file hashes solely because of metadata or compression.
  // Browser attestation must still verify the approved style change.
  for(const viewport of sizes){
   const before=output.find(x=>x.phase==='before'&&x.viewport===viewport);
   const after=output.find(x=>x.phase==='after'&&x.viewport===viewport);
   if(before.pixelDigest===after.pixelDigest)
    throw Error('Unchanged before and after screenshot pixels');
  }
  const encoding=new TextEncoder().encode(JSON.stringify({assignmentId:'8019',grantDigest,captures:output}));
  const evidenceDigest=hex(new Uint8Array(await crypto.subtle.digest('SHA-256',encoding)));
  return Object.freeze({status:'verified',assignmentId:'8019',grantDigest,
    evidenceDigest,captures:Object.freeze(output)});
 };
}
