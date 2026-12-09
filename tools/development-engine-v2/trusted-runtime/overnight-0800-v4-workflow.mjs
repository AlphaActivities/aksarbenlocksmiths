import {WorkflowEntrypoint} from 'cloudflare:workers';
import postgres from 'postgres';
import {makeOvernight0800V4Execution} from './overnight-0800-v4-execution.mjs';
import {awaitStagingReceipt,readStagingReceipt} from './dynamic-staging.mjs';
import {withMikeGitHubInstallation} from './mike-github-identity.mjs';

const instance='alpha-v2-overnight-0800-v4';
const exact={
 candidateSha:'8767c5144fa8d6aaf78b822f614aa24784625455',
 candidateDigest:'748f990f93e94ba16e6226845e32b35e830d418d857beb65fe7f8cef92fad9fe'
};
const once={retries:{limit:0,delay:'1 second'},timeout:'120 seconds'};

export class Overnight0800V4Workflow extends WorkflowEntrypoint{
 async run(event,step){
  if(event.instanceId!==instance||event.payload?.assignmentId!=='8018')
   throw Error('Unapproved overnight v4 workflow request');
  const execution=makeOvernight0800V4Execution({env:this.env,postgresFactory:postgres});
  const claim=await step.do('Claim exact independently accepted v4 candidate',once,()=>
   execution.claimAccepted(exact));
  const input={...exact,lease:claim.lease};
  const staged=await step.do('Promote one approved CSS change to private staging',once,()=>
   execution.promoteAccepted(input));
  await awaitStagingReceipt({step,commit:staged.sha,prefix:'v4-8018',
   poll:commit=>withMikeGitHubInstallation(this.env,request=>readStagingReceipt(request,commit))});
  return step.do('Collect private visual evidence and permanently complete',once,()=>
   execution.finishVerified({...input,stagingCommit:staged.sha}));
 }
}
