import {openAssignmentStorageSession} from './overnight-8019-storage-session.mjs';

export function makeMikePredecessorStorage(env, createClient) {
  if (env?.ALPHA_V2_MIKE_EVIDENCE_ENABLED !== '1') throw Error('Mike evidence execution disabled');
  if (typeof createClient !== 'function') throw TypeError('Storage client required');
  return Object.freeze({
    async get(key) {
      if (key !== 'alpha-v2/private-evidence/8019/receipt.json') throw Error('Predecessor storage path denied');
      const storage = await openAssignmentStorageSession({
        createClient,
        publishableKey: env.MIKE_EVIDENCE_SUPABASE_KEY,
        email: env.MIKE_EVIDENCE_SUPABASE_EMAIL,
        password: env.MIKE_EVIDENCE_SUPABASE_PASSWORD,
        userId: env.MIKE_EVIDENCE_SUPABASE_USER_ID
      }, '8019');
      const receipt = await storage.get(key);
      if (receipt === null) return null;
      if (typeof receipt.text !== 'function') throw Error('Invalid predecessor receipt body');
      return Object.freeze({json: async () => JSON.parse(await receipt.text())});
    }
  });
}
