import {allowedPaths as legacyAllowedPaths} from './batch-001-executor.mjs';

// Separate scope used only by a future independently signed Batch 002 manifest.
// Existing Batch 001, standing grants and synthetic batches keep their old policy.
const BATCH002_BY_POSITION=Object.freeze({
  1:['src/admin/Settings.tsx'],
  2:['src/admin/Settings.tsx','src/admin/main.tsx'],
  3:['public/admin/sw.js','netlify/functions/lib/push.mjs'],
  4:['public/admin/sw.js','src/admin/api.ts'],
  5:['src/admin/api.ts','src/admin/Notifications.tsx'],
  6:['netlify/functions/lib/push.mjs','src/admin/Settings.tsx'],
  7:['src/admin/Settings.tsx'],
  8:['netlify/functions/crm.mjs','src/admin/Settings.tsx'],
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
