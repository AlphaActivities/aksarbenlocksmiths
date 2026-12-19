import {restoreMikeCheckpoint} from './mike-recovery-checkpoint.review.mjs';
// Review only. Metadata verifier must independently authenticate original evidence.
export function makeMikeRecoveryStorage({storage, verifyMetadata}) {
  if (typeof storage?.get !== 'function' || typeof verifyMetadata !== 'function') throw Error('Trusted checkpoint providers required');
  return async ({identity, checkpoint}) => {
    if (identity?.assignmentId !== '8019' || !/^[a-f0-9]{40}$/.test(identity.commit ?? '') ||
        !/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/.test(identity.version ?? '') ||
        ![390,820,1440].includes(identity.viewport)) throw Error('Invalid recovery storage identity');
    // Supabase bucket alpha-v2-mike-evidence stores object names relative to the bucket.
    // The persisted 8019 checkpoint is before/<commit>/<version>/390.png.
    const key = 'before/' + identity.commit + '/' + identity.version + '/' + identity.viewport + '.png';
    if (checkpoint?.objectKey !== key) throw Error('Checkpoint outside permitted storage path');
    return restoreMikeCheckpoint({identity, checkpoint, verifyMetadata, readObject: async requested => {
      if (requested !== key) throw Error('Checkpoint storage scope mismatch');
      const object = await storage.get(key);
      if (!object || typeof object.arrayBuffer !== 'function') throw Error('Checkpoint unavailable');
      return new Uint8Array(await object.arrayBuffer());
    }});
  };
}
