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
  return {bytes, sha256:digest, identity:{...identity}};
}
