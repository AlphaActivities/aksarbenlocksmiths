import {makeAssignmentSupabaseStorage} from './overnight-8019-supabase-storage.mjs';

import {assignmentEvidencePrefix} from './assignment-evidence-storage-keys.mjs';

const projectUrl = 'https://zkmpjxqalntloinlaxmh.supabase.co';
const bucketName = 'alpha-v2-mike-evidence';

// Call from the private Worker with secret bindings. The publishable key
// identifies the project; the dedicated user session supplies bucket authority.
export async function openAssignmentStorageSession({createClient, publishableKey, email, password, userId}, assignmentId) {
  assignmentEvidencePrefix(assignmentId);
  if (typeof createClient !== 'function' ||
      !/^sb_publishable_[a-zA-Z0-9_-]+$/.test(publishableKey ?? '') ||
      typeof email !== 'string' || !email.includes('@') ||
      typeof password !== 'string' || !password ||
      !/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(userId ?? '')) {
    throw Error('Dedicated Mike evidence credentials unavailable');
  }
  const client = createClient(projectUrl, publishableKey, {
    auth: {autoRefreshToken: false, persistSession: false, detectSessionInUrl: false}
  });
  const {data, error} = await client.auth.signInWithPassword({email, password});
  if (error || data?.user?.id !== userId || !data.session?.access_token) {
    throw Error('Dedicated Mike evidence authentication failed');
  }
  return makeAssignmentSupabaseStorage(client.storage.from(bucketName), assignmentId);
}

export function open8019StorageSession(options) {
  return openAssignmentStorageSession(options, '8019');
}
