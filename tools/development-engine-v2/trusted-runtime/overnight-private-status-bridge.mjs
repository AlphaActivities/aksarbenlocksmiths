// Private Worker boundary, called only with a separately trusted owner verifier.
// Not attached to fetch, scheduled cron or any customer endpoint.
// This module has no network side effects until an authenticated read is invoked.
import {makePrivateOvernightOwnerStatus} from './overnight-owner-status-runtime.mjs';

export async function readProtectedOvernightStatus({
 env,postgresFactory,requireOwner,batchId
}={}){
 if(typeof requireOwner!=='function')
  throw Error('Trusted owner verifier missing');
 if(batchId!=='0800')
  throw Error('Unapproved owner status batch');
 const reader=makePrivateOvernightOwnerStatus({env,postgresFactory,requireOwner});
 return reader.readStatus(batchId);
}
