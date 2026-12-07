const SHA=/^[a-f0-9]{40}$/;
const SUITES=new Set(['notification-healthy','notification-pending-worker','notification-denied','notification-unsupported','notification-push-disabled']);
// Read-only plan validator; it never grants publication authority.
export function validateVerificationOnlyPlan(approved,position){
 const task=approved?.tasks?.[position-1];
 const plan=task?.execution;
 if(plan?.mode!=='verify-only')return null;
 if(!SHA.test(plan.base??'')||!SUITES.has(plan.suite)||Object.keys(plan).sort().join(',')!=='base,mode,suite')
  throw Error('Invalid independently reviewed verification-only plan');
 return plan;
}
