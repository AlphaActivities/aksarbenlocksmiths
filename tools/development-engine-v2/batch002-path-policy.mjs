import {allowedPaths as legacyAllowedPaths} from './batch-001-executor.mjs';

// Narrow, reusable authority for replacement Batch 002.
// Task count and position are arbitrary; audit-only plans cannot edit.
// The independent signer still owns the immutable approved manifest.
const LUXURY_PATHS=Object.freeze(['src/admin/main.tsx','src/admin/admin.css']);
const LUXURY_CLIENT='mike';
const LUXURY_POLICY=Object.freeze({
 additionalSpend:0,productionAllowed:false,noLiveCustomerDataWrites:true,
 stagingOnlyAfterTests:true,stopOnUnverifiedFailure:true,autonomousExecutionRequired:true
});
function validPolicy(approved){
 return approved?.client===LUXURY_CLIENT&&Object.entries(LUXURY_POLICY).every(([k,v])=>approved.policy?.[k]===v);
}
export function candidatePathsForTask(approved,position){
 if(!approved||!Number.isInteger(position)||position<1||
    !Array.isArray(approved.tasks)||approved.tasks[position-1]?.position!==position)
  throw Error('Unknown candidate scope');
 if(approved.batchId!=='002')return legacyAllowedPaths;
 if(!validPolicy(approved))throw Error('Unapproved Batch 002 scope');
 const execution=approved.tasks[position-1]?.execution;
 if(!execution||execution.mode==='audit-only'||execution.mode==='verify-only')return [];
 return LUXURY_PATHS;
}
export function requireCandidatePaths(approved,position,paths){
 const permitted=candidatePathsForTask(approved,position);
 if(!Array.isArray(paths)||paths.length<1||new Set(paths).size!==paths.length||
    paths.some(path=>typeof path!=='string'||!permitted.includes(path)))
   throw Error('Candidate path outside independently approved assignment scope');
 return true;
}
