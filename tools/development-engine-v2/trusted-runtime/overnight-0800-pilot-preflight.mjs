// Isolated, owner-authenticated, READ ONLY pilot readiness composition.
// No HTTP exposure, scheduler registration, grant signing, task claiming,
// production writes, worker activation, or staging deployment authority.
import {readOvernightPilotReadiness} from '../overnight-pilot-readiness.mjs';
import {makeOvernightRegistrationPostgres} from './overnight-0800-registration-postgres.mjs';
import {makeOvernightClaimPorts} from './overnight-claim-postgres.mjs';
import {verifyPublishedOvernight0800} from './overnight-0800-signer-readback.mjs';

export function makePrivateOvernight0800Preflight({
 env,postgresFactory,fetcher,requireOwner,inspectRunner,
 readClock=()=>Date.now(),readOnlyEnabled=false
}={}){
 if(typeof requireOwner!=='function'||typeof inspectRunner!=='function'||
  typeof readClock!=='function'||typeof fetcher!=='function')
  throw Error('Trusted overnight preflight ports unavailable');
 const reg=makeOvernightRegistrationPostgres({env,postgresFactory,
  enabled:readOnlyEnabled===true});
 const claimPorts=makeOvernightClaimPorts({env,postgresFactory,
  enabled:readOnlyEnabled===true});
 let verifiedRegistration,stamp;
 const ports={
  requireOwner,
  readClock:async()=>{
   stamp=readClock();
   if(!Number.isFinite(stamp))throw Error('Trusted overnight clock unavailable');
   return stamp;
  },
  readRegistration:async({batchId})=>{
   const value=await reg.readRegistration({batchId});
   verifiedRegistration=value;
   if(!value)return null;
   return {...value,productionAllowed:false,additionalSpend:0};
  },
  verifyGrant:async scope=>{
   const source=verifiedRegistration;
   if(!source||scope.batchId!=='0800'||
    scope.manifestDigest!==source.manifestDigest||
    scope.approvalCommit!==source.approvalCommit)
    throw Error('Unregistered independent grant scope');
   return verifyPublishedOvernight0800({registered:source,
    fetcher,readClock:()=>stamp});
  },
  readCheckpoint:async({batchId})=>{
   if(batchId!=='0800')throw Error('Unapproved private checkpoint');
   try{return await claimPorts.loadCheckpoint(batchId)}
   catch(e){
    if(e?.message==='Protected checkpoint receipt missing')return null;
    throw e;
   }
  },
  inspectRunner:async({batchId})=>{
   if(batchId!=='0800')throw Error('Unapproved runner inspection');
   return inspectRunner({batchId});
  }
 };
 return Object.freeze({
  readReadiness:batchId=>{
   if(batchId!=='0800')throw Error('Unapproved private pilot identity');
   return readOvernightPilotReadiness({batchId,ports});
  }
 });
}
