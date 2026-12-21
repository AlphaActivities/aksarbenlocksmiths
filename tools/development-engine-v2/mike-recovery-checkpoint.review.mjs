// Review only. The caller must authenticate the original checkpoint metadata.
export async function restoreMikeCheckpoint({identity, checkpoint, readObject, verifyMetadata}) {
  if (identity?.assignmentId !== '8019' || !/^[a-f0-9]{64}$/.test(identity.manifestDigest ?? '') ||
      !/^[a-f0-9]{40}$/.test(identity.commit ?? '') || !/^[a-f0-9-]{36}$/.test(identity.version ?? '') ||
      ![390,820,1440].includes(identity.viewport)) throw Error('Invalid checkpoint identity');
  if (await verifyMetadata(checkpoint, identity) !== true) throw Error('Unauthenticated checkpoint');
  for (const key of ['assignmentId','manifestDigest','commit','version','viewport']) {
    if (checkpoint[key] !== identity[key]) throw Error('Checkpoint identity mismatch');
  }
  if (checkpoint.phase !== 'before' || !/^[a-f0-9]{64}$/.test(checkpoint.sha256 ?? '') ||
      typeof checkpoint.objectKey !== 'string' || !checkpoint.objectKey) throw Error('Invalid checkpoint metadata');
  const bytes = await readObject(checkpoint.objectKey);
  if (!(bytes instanceof Uint8Array) || bytes.length < 45 ||
      ![137,80,78,71,13,10,26,10].every((v,i)=>bytes[i]===v)) throw Error('Invalid checkpoint PNG');
  const header = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (header.getUint32(8) !== 13 || header.getUint32(12) !== 0x49484452 ||
      header.getUint32(16) !== identity.viewport || header.getUint32(20) === 0)
    throw Error('Invalid checkpoint PNG dimensions');
  const digest = Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', bytes)), v=>v.toString(16).padStart(2,'0')).join('');
  if (digest !== checkpoint.sha256) throw Error('Checkpoint digest mismatch');
  let offset=8, idat=false, ended=false, closedData=false;
  while(offset<bytes.length){
    if(bytes.length-offset<12) throw Error('Invalid checkpoint PNG chunk');
    const length=header.getUint32(offset), type=header.getUint32(offset+4);
    if(length>bytes.length-offset-12) throw Error('Invalid checkpoint PNG chunk length');
    const end=offset+8+length;
    let crc=0xffffffff;
    for(let i=offset+4;i<end;i++){crc^=bytes[i];for(let j=0;j<8;j++)crc=(crc>>>1)^((crc&1)?0xedb88320:0);}
    if(((crc^0xffffffff)>>>0)!==header.getUint32(end)) throw Error('Invalid checkpoint PNG CRC');
    if(type===0x49484452 && offset!==8) throw Error('Duplicate PNG header');
    if(type===0x49444154){if(closedData) throw Error('Noncontiguous PNG data');idat=true;}
    else if(idat) closedData=true;
    offset=end+4;
    if(type===0x49454e44){if(length!==0 || !idat || offset!==bytes.length) throw Error('Invalid checkpoint PNG ending');ended=true;break;}
  }
  if(!ended) throw Error('Missing checkpoint PNG ending');
  return {bytes, sha256:digest, identity:{...identity}};
}
