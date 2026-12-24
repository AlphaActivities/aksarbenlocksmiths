import {makeMikeStandingMigrationPrivateReview,safeStandingReadFailure} from './mike-standing-migration-private-review.mjs';
import {standingMigrationReview as pin} from '../mike-standing-migration-admission.review.mjs';

// An additive, private diagnostic export only. No routes, schedules, SQL,
// storage, browser bindings, execution grant or assignment API are wired here.
export const standingReviewProbeId='mike-8019-standing-review-v2-51097993758-classified';
const hex40=/^[a-f0-9]{40}$/;
const hex64=/^[a-f0-9]{64}$/;
function requireReadOnlyResult(r){
  if(r?.kind!=='mike-8019-standing-migration-review'||
    r.scope!=='mike-private-staging'||r.assignmentId!=='8019'||
    r.reviewedCommit!==pin.reviewedCommit||r.migrationDigest!==pin.migrationDigest||
    r.bundleVerified!==true||r.ownerAuthorized!==true||r.machineVerificationPassed!==true||
    r.freshBaselineApproved!==true||r.validUntilRevoked!==true||
    r.independentHumanReview!==false||r.historicalProvenanceVerified!==false||
    r.migrationApplied!==false||r.migrationExecutionAuthorized!==false||
    r.executionAuthorized!==false||r.additionalSpendCents!==0||
    !hex40.test(r.signerHead??'')||!hex64.test(r.approvalId??'')){
    throw Error('Standing policy diagnostic returned a noncanonical review');
  }
  // Allowlist persisted fields. Never persist raw responses, tokens, SQL or input.
  return {
    kind:'mike-8019-standing-policy-diagnostic',scope:'mike-private-staging',
    assignmentId:'8019',reviewedCommit:pin.reviewedCommit,migrationDigest:pin.migrationDigest,
    approvalId:r.approvalId,signerHead:r.signerHead,bundleVerified:true,
    ownerAuthorized:true,machineVerificationPassed:true,validUntilRevoked:true,
    independentHumanReview:false,historicalProvenanceVerified:false,
    freshBaselineApproved:true,migrationApplied:false,migrationExecutionAuthorized:false,
    executionAuthorized:false,additionalSpendCents:0
  };
}
export function makeMikeStandingMigrationWorkflow({WorkflowEntrypoint,fetcher=fetch}){
  if(typeof WorkflowEntrypoint!=='function'||typeof fetcher!=='function')throw Error('Invalid private diagnostic dependencies');
  return class MikeStandingMigrationReview extends WorkflowEntrypoint {
    async run(event,step){
      const env=this.env;
      if(env?.ALPHA_V2_MIKE_STANDING_REVIEW_ENABLED!=='1'||
        env.WORKERS_FREE_CONFIRMED!=='1'||
        env.ALPHA_V2_OVERNIGHT_V4_ENABLED!=='0'||
        env.ALPHA_V2_OVERNIGHT_SERVICE_VISUAL_ENABLED!=='0'){
        throw Error('Private standing review diagnostic disabled');
      }
      const payload=event?.payload;
      if(event?.instanceId!==standingReviewProbeId||!payload||typeof payload!=='object'||
        Array.isArray(payload)||Object.keys(payload).length!==1||payload.probeId!==standingReviewProbeId){
        throw Error('Private standing review instance rejected');
      }
      return step.do('Verify exact standing owner policy and migration bundle',{
        retries:{limit:0,delay:'1 second'},timeout:'90 seconds'
      },async ctx=>{
        if(ctx?.attempt!==1)throw Error('Private standing review retry refused');
        try{
          const review=makeMikeStandingMigrationPrivateReview({env,fetcher});
          return requireReadOnlyResult(await review());
        }catch(error){
          // The error class exposes only a fixed stage/code pair, never raw provider error.
          throw Error('Private standing policy diagnostic failed closed: '+safeStandingReadFailure(error));
        }
      });
    }
  };
}
