// Review only. Provider ports must be authenticated and independently reviewed.
import {createHash} from 'node:crypto';
const bucket='alpha-v2-mike-evidence';
const namespace='fresh-baseline-review/8019/82c04237483c2e89478310e3517e2cfc4ab3d7c7e4bf38b46b5d1c802251c43c';
export function makePrivateBaselinePort({readBucketMetadata,downloadBounded,readVerifiedCaptureDigest}){
 for(const fn of [readBucketMetadata,downloadBounded,readVerifiedCaptureDigest]) if(typeof fn!=='function') throw new Error('Missing trusted provider port');
 return async key=>{
  if(![390,820,1440].some(w=>key===namespace+'/'+w+'.png')) throw new Error('Invalid private review key');
  const check=async()=>{const b=await readBucketMetadata(bucket);if(b?.id!==bucket||b.public!==false)throw new Error('Private bucket required');};
  await check();
  const expected=await readVerifiedCaptureDigest(key);
  if(typeof expected!=='string'||!/^[a-f0-9]{64}$/.test(expected))throw new Error('Independent digest required');
  const data=await downloadBounded(bucket,key,16000000);
  if(!(data instanceof Uint8Array)||data.byteLength<24||data.byteLength>16000000)throw new Error('Invalid private capture');
  const bytes=Buffer.from(data);
  if(createHash('sha256').update(bytes).digest('hex')!==expected)throw new Error('Independent digest mismatch');
  await check();
  if(await readVerifiedCaptureDigest(key)!==expected)throw new Error('Digest changed during readback');
  return {key,private:true,bytes,sha256:expected};
 };
}
