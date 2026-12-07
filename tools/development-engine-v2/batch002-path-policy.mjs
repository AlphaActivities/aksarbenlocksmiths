import {allowedPaths as legacyAllowedPaths} from './batch-001-executor.mjs';

// Luxury navigation scope used only by a future independently signed replacement Batch 002 manifest.
// Existing Batch 001, standing grants and synthetic batches keep their old policy.
const BATCH002_BY_POSITION=Object.freeze({
  1:['src/admin/main.tsx'],
  2:['src/admin/admin.css'],
  3:['src/admin/main.tsx'],
  4:['src/admin/admin.css'],
  5:['src/admin/admin.css'],
  6:['src/admin/admin.css'],
  7:['src/admin/admin.css'],
  8:['src/admin/main.tsx','src/admin/admin.css'],
  9:[],
  10:[]
});

export function candidatePathsForTask(approved,position){
 if(!approved || !Number.isInteger(position) || position<1 ||
    !Array.isArray(approved.tasks) || approved.tasks[position-1]?.position!==position)
  throw Error('Unknown candidate scope');
 if(approved.batchId!=='002')return legacyAllowedPaths;
 if(approved.client!=='mike'||approved.policy?.productionAllowed!==false||
   approved.policy?.additionalSpend!==0||approved.policy?.noLiveCustomerDataWrites!==true||
   approved.policy?.stagingOnlyAfterTests!==true||approved.policy?.stopOnUnverifiedFailure!==true||
   approved.policy?.autonomousExecutionRequired!==true)
  throw Error('Unapproved Batch 002 scope');
 return BATCH002_BY_POSITION[position]??[];
}

export function requireCandidatePaths(approved,position,paths){
 const permitted=candidatePathsForTask(approved,position);
 if(!Array.isArray(paths)||paths.length<1||new Set(paths).size!==paths.length||
    paths.some(path=>typeof path!=='string'||!permitted.includes(path)))
   throw Error('Candidate path outside independently approved assignment scope');
 return true;
}
