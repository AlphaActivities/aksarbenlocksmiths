import {readOvernightOwnerStatus} from './overnight-owner-status.mjs';
import {makeOvernightStatusPostgres} from './overnight-status-postgres.mjs';

// Private read-only composition for a future authenticated Command Center.
// The owner verifier is supplied by the trusted Worker, not a request payload.
// This module does not expose a public HTTP route or authorize execution.
export function makePrivateOvernightOwnerStatus({env,postgresFactory,requireOwner}={}){
 if(typeof requireOwner!=='function')
  throw Error('Trusted owner verifier unavailable');
 const database=makeOvernightStatusPostgres({env,postgresFactory});
 const ports=Object.freeze({requireOwner,readStatusSummary:database.readStatusSummary});
 return Object.freeze({readStatus:batchId=>readOvernightOwnerStatus({batchId,ports})});
}
