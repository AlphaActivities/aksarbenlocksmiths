// Mike private staging PNG decoder, review only. Pure Web Streams and Web
// Compression API, no external packages, network, secrets or image services.
// Accept only ordinary noninterlaced RGB8/RGBA8 browser screenshots.
// Reject unsupported images rather than pretending they have been decoded.
const signature=[137,80,78,71,13,10,26,10];
function crc32(data,start,end){
 let crc=0xffffffff;
 for(let i=start;i<end;i++){
  crc^=data[i];
  for(let j=0;j<8;j++)crc=(crc>>>1)^((crc&1)?0xedb88320:0);
 }
 return (crc^0xffffffff)>>>0;
}
function parsePng(input){
 if(!(input instanceof Uint8Array)||input.length<57||input.length>16000000||
    !signature.every((v,i)=>input[i]===v))
  throw Error('Untrusted PNG input');
 const data=new DataView(input.buffer,input.byteOffset,input.byteLength);
 let offset=8,width=0,height=0,channels=0,seenHeader=false,seenData=false,closedData=false,done=false;
 const fragments=[];let compressedTotal=0;
 while(offset<input.length){
  if(offset+12>input.length)throw Error('Truncated PNG chunk');
  const length=data.getUint32(offset),type=data.getUint32(offset+4);
  if(length>input.length-offset-12)throw Error('Invalid PNG length');
  const end=offset+8+length;
  if(crc32(input,offset+4,end)!==data.getUint32(end))throw Error('PNG CRC mismatch');
  if(!seenHeader){
   if(type!==0x49484452||length!==13)throw Error('Missing PNG header');
   width=data.getUint32(offset+8);height=data.getUint32(offset+12);
   const depth=input[offset+16],color=input[offset+17];
   if(width<1||width>1440||height<1||height>12000||
      ![2,6].includes(color)||depth!==8||input[offset+18]!==0||
      input[offset+19]!==0||input[offset+20]!==0)
    throw Error('Unsupported browser PNG format');
   channels=color===2?3:4;seenHeader=true;
  }else if(type===0x49484452)throw Error('Duplicate PNG header');
  else if(type===0x49444154){
   if(closedData)throw Error('Noncontiguous compressed PNG data');
   if(length===0)throw Error('Empty PNG data chunk');
   seenData=true;
   compressedTotal+=length;
   if(compressedTotal>15000000)throw Error('Oversized PNG compression');
   fragments.push(input.subarray(offset+8,end));
  }else{
   if(seenData)closedData=true;
   if(type===0x49454e44){
    if(length!==0||!seenData||end+4!==input.length)throw Error('Invalid PNG ending');
    done=true;break;
   }
   // PNG critical chunks are uppercase at the first type byte. Only the
   // ordinary IDAT and IHDR/IEND family are permitted for screenshots.
   if(((type>>>24)&32)===0)throw Error('Unexpected PNG critical chunk');
  }
  offset=end+4;
 }
 if(!done)throw Error('Unfinished PNG');
 const expected=(width*channels+1)*height;
 if(expected>95000000)throw Error('Oversized PNG decoded image');
 const compressed=new Uint8Array(compressedTotal);
 let pos=0;
 for(const bytes of fragments){compressed.set(bytes,pos);pos+=bytes.length;}
 return {width,height,channels,expected,compressed};
}
async function inflateZlib(compressed,expected){
 if(typeof DecompressionStream!=='function')throw Error('Trusted decompression unavailable');
 const stream=new ReadableStream({
  start(controller){controller.enqueue(compressed);controller.close();}
 }).pipeThrough(new DecompressionStream('deflate'));
 const reader=stream.getReader(),raw=new Uint8Array(expected);
 let length=0;
 try{
  while(true){
   const {value,done}=await reader.read();
   if(done)break;
   if(!(value instanceof Uint8Array)||length+value.length>expected)
    throw Error('Invalid or oversized decoded pixels');
   raw.set(value,length);length+=value.length;
  }
 }catch(e){
  await reader.cancel().catch(()=>{});
  throw Error('Invalid PNG compressed pixels');
 }
 if(length!==expected)throw Error('Incomplete PNG pixel data');
 return raw;
}
async function reconstruct(raw,width,height,channels){
 const stride=width*channels;
 const canonicalStride=width*4;
 let pos=0;
 let previous=new Uint8Array(stride);
 let current=new Uint8Array(stride);
 // Hash canonical RGBA pixels, including an opaque alpha byte for RGB.
 // PNG metadata, compression and RGB versus opaque RGBA encoding must not
 // make a visually unchanged screenshot look different.
 const batchBytes=Math.max(canonicalStride,Math.floor(1048576/canonicalStride)*canonicalStride);
 const batch=new Uint8Array(batchBytes),blockHashes=[];
 let used=0;
 const hashBlock=async end=>{
  const rawHash=new Uint8Array(await crypto.subtle.digest('SHA-256',batch.subarray(0,end)));
  blockHashes.push(Array.from(rawHash,v=>v.toString(16).padStart(2,'0')).join(''));
 };
 for(let y=0;y<height;y++){
  const filter=raw[pos++];
  if(filter>4)throw Error('Invalid PNG row filter');
  for(let x=0;x<stride;x++){
   const original=raw[pos++];
   const left=x>=channels?current[x-channels]:0;
   const above=previous[x];
   const upperLeft=x>=channels?previous[x-channels]:0;
   let predict=0;
   if(filter===1)predict=left;
   else if(filter===2)predict=above;
   else if(filter===3)predict=Math.floor((left+above)/2);
   else if(filter===4){
    const p=left+above-upperLeft;
    const a=Math.abs(p-left),b=Math.abs(p-above),c=Math.abs(p-upperLeft);
    predict=a<=b&&a<=c?left:b<=c?above:upperLeft;
   }
   current[x]=(original+predict)&255;
  }
  if(channels===4){
   batch.set(current,used);
  }else{
   for(let x=0;x<width;x++){
    const base=x*3,dest=used+x*4;
    batch[dest]=current[base];
    batch[dest+1]=current[base+1];
    batch[dest+2]=current[base+2];
    batch[dest+3]=255;
   }
  }
  used+=canonicalStride;
  if(used===batch.length){await hashBlock(used);used=0;}
  const t=previous;previous=current;current=t;
 }
 if(used>0)await hashBlock(used);
 const scope=new TextEncoder().encode(width+':'+height+':rgba:'+blockHashes.join(':'));
 const digest=new Uint8Array(await crypto.subtle.digest('SHA-256',scope));
 const pixelDigest=Array.from(digest,v=>v.toString(16).padStart(2,'0')).join('');
 // This is an identity of decoded pixel bytes, not an assessment of UI intent.
 return {pixelBytes:height*stride,pixelDigest};
}
export async function decodeMikePngPixels(bytes){
 const png=parsePng(bytes);
 const raw=await inflateZlib(png.compressed,png.expected);
 const result=await reconstruct(raw,png.width,png.height,png.channels);
 return Object.freeze({decoded:true,complete:true,width:png.width,height:png.height,
  colorChannels:png.channels,pixelBytes:result.pixelBytes,pixelDigest:result.pixelDigest});
}
