// Verification-only execution contract. No proposal or publication ports.
// Evidence must be bound to the immutable approved source and to an
// independent GitHub Actions run of the approved test workflow.
const SHA=/^[a-f0-9]{40}$/;
const SUITES=new Set(['notification-healthy','notification-pending-worker','notification-denied','notification-unsupported','notification-push-disabled']);
const WORKFLOW='.github/workflows/alpha-v2-verification-acceptance.yml';
const BRANCH='dev/development-engine-v2-results';
const REPO='AlphaActivities/aksarbenlocksmiths';

export async function verifyPinnedSource({approved,position,readSource,accept,recheck}) {
 const task=approved?.tasks?.[position-1], plan=task?.execution;
 if(!task||task.position!==position||plan?.mode!=='verify-only'||Object.keys(plan).sort().join(',')!=='base,mode,suite'||!SHA.test(plan.base)||!SUITES.has(plan.suite))throw Error('Invalid verification approval');
 for(const port of [readSource,accept,recheck])if(typeof port!=='function')throw Error('Missing independent verification port');
 const source=await readSource(plan.base);
 if(source?.sha!==plan.base)throw Error('Source mismatch');
 const request={batchId:approved.batchId,position,base:plan.base,suite:plan.suite};
 const receipt=await accept(request);
 if(!receipt||receipt.state!=='passed'||!Number.isSafeInteger(receipt.runId)||receipt.runId<1||
    !SHA.test(receipt.sha??'')||!/^[a-f0-9]{32}$/.test(receipt.nonce??'')||
    Object.keys(request).some(k=>receipt[k]!==request[k]))throw Error('Acceptance mismatch');
 const proof=await recheck(receipt.runId,request,receipt);
 if(!proof||proof.state!=='passed'||proof.runId!==receipt.runId||Object.keys(request).some(k=>proof[k]!==request[k])||
    proof.repository!==REPO||proof.branch!==BRANCH||proof.workflow!==WORKFLOW||
    proof.headSha!==receipt.sha||proof.sha!==receipt.sha||proof.nonce!==receipt.nonce||
    proof.event!=='push'||proof.conclusion!=='success'||
    proof.status!=='completed'||proof.candidateBase!==plan.base||
    !Array.isArray(proof.passedSuites)||!proof.passedSuites.includes(plan.suite)||
    !Array.isArray(proof.widths)||JSON.stringify(proof.widths)!=='[390,820,1440]')
    throw Error('Independent evidence mismatch');
 return {status:'verified',position,sha:plan.base,receipt:proof};
}
