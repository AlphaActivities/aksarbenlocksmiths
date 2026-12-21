// Review-only private storage readback. No writes or execution.
import { createHash } from 'node:crypto';
export function makeFreshBaselineReadback({readPrivateObject, namespace}){
 if(typeof readPrivateObject!=='function'||typeof namespace!=='string'||!/^fresh-baseline-review\/8019\/[a-f0-9]{64}$/.test(namespace)) throw new Error('Invalid private review storage configuration');
 return async function readCapture(width){
  if(![390,820,1440].includes(width)) throw new Error('Invalid viewport');
  const key=namespace+'/'+width+'.png';
  const object=await readPrivateObject(key);
  if(object?.key!==key||object?.private!==true||!(object.bytes instanceof Uint8Array)||object.bytes.byteLength<24||object.bytes.byteLength>16000000) throw new Error('Invalid private object');
  const bytes=Buffer.from(object.bytes);
  const digest=createHash('sha256').update(bytes).digest('hex');
  if(object.sha256!==digest) throw new Error('Private object readback mismatch');
  return {bytes};
 };
}
