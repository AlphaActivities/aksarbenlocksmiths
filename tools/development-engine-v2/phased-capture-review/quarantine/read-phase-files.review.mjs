// Review-only local quarantine file reader. Not Docker extraction or a
// production authority. The approved host must create an isolated 0700
// directory with exact three 0600 files before independent closure; caller
// cannot supply a general path to a live service.
import {constants as C} from 'node:fs';
import {lstat,readdir,open} from 'node:fs/promises';
import {resolve,join} from 'node:path';
import {createHash} from 'node:crypto';
import {decodeMikePngPixels} from '../../mike-png-pixels.review.mjs';
const W=[390,820,1440], need=x=>{if(!x)throw Error('phase quarantine held')};
const sha=b=>createHash('sha256').update(b).digest('hex');
export async function readPhaseFilesReview({mode,phase,directory,maxBytesEach,verifyQuarantine}){
 need(mode==='disposable-quarantine-review-only'&&['before','after'].includes(phase)&&typeof verifyQuarantine==='function'&&Number.isSafeInteger(maxBytesEach)&&maxBytesEach>=57&&maxBytesEach<=700000&&typeof directory==='string'&&resolve(directory)===directory);
 // Real protected host must bind directory identity to the operation,
 // isolate its parent, and check actual stop/closure before exposing bytes.
 const d=await lstat(directory);
 need(d.isDirectory()&&!d.isSymbolicLink()&&(d.mode&0o777)===0o700&&d.uid===process.getuid());
 need(await verifyQuarantine(Object.freeze({phase,directory,device:String(d.dev),inode:String(d.ino)}))===true);
 const names=(await readdir(directory)).sort();need(JSON.stringify(names)===JSON.stringify(W.map(w=>w+'.png').sort()));
 const out=[];
 for(const width of W){
  const file=join(directory,width+'.png');
  const handle=await open(file,C.O_RDONLY|C.O_NOFOLLOW|C.O_NONBLOCK);
  try{
   const st=await handle.stat();
   need(st.isFile()&&st.nlink===1&&st.uid===process.getuid()&&(st.mode&0o777)===0o600&&st.size>=57&&st.size<=maxBytesEach);
   const b=Buffer.alloc(st.size);let n=0;
   while(n<b.length){const r=await handle.read(b,n,b.length-n,n);need(r.bytesRead>0);n+=r.bytesRead}
   const tail=Buffer.alloc(1);need((await handle.read(tail,0,1,n)).bytesRead===0);
   const end=await handle.stat();need(end.dev===st.dev&&end.ino===st.ino&&end.size===st.size&&end.mtimeMs===st.mtimeMs&&end.ctimeMs===st.ctimeMs&&end.nlink===1);
   const px=await decodeMikePngPixels(b);
   need(px.complete===true&&px.decoded===true&&px.width===width&&px.height===1000);
   out.push(Object.freeze({width,height:1000,bytes:b,sha256:sha(b),pixelDigest:px.pixelDigest}));
  }finally{await handle.close()}
 }
 const last=await lstat(directory);need(last.ino===d.ino&&last.dev===d.dev&&last.mtimeMs===d.mtimeMs&&last.ctimeMs===d.ctimeMs&&JSON.stringify((await readdir(directory)).sort())===JSON.stringify(names));
 return Object.freeze(out);
}
