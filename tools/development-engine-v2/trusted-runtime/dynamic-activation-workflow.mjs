import {validateMultiPlan} from '../approved-ai-multi.mjs';
import {candidatePathsForTask} from '../batch002-path-policy.mjs';
import {proposeScopedMulti} from './scoped-multi-proposal.mjs';
import {approvedStandingManifest} from './standing-preview-live.mjs';
import {requireSignedDevelopmentManifest} from './standing-development-live.mjs';
import { Buffer } from 'node:buffer';
import { WorkerEntrypoint, WorkflowEntrypoint } from 'cloudflare:workers';
import postgres from 'postgres';
import approved900 from '../requests/dynamic-browser-smoke-approval.json';
import approved901 from '../requests/batch-901-approval.json';
import { proposeSmokeComment } from './batch-901-proposal.mjs';
import approved011 from '../requests/assignment011-approval.json';
import { proposeAssignment011 } from './assignment011-proposal.mjs';
import approved902 from '../requests/batch-902-approval.json';
import approved903 from '../requests/batch-903-approval.json';
import approved904 from '../requests/batch-904-approval.json';
import approved905 from '../requests/batch-905-approval.json';
const approvedBatches = new Map([approved900, approved901, approved011, approved902, approved903, approved904, approved905].map(manifest => [manifest.batchId, manifest]));
import {createReusableApprovalReader} from './reusable-approval-reader.mjs';
import { createPinnedApprovalReader } from './pinned-approval-reader.mjs';
import { assertExactApproval } from './dynamic-approval-registry.mjs';
import { pinnedApprovalCommits } from './pinned-approval-commits.mjs';
async function approvalFor(env,id,standingSubmitted=null) {
  // Batch 002 never falls back to the v1 entrance styling grant or caller
  // supplied unsigned proof. The live Supabase record must match the
  // independently signed and currently unrevoked private UI grant.
  if(id==='002'){
    if(env.ALPHA_V2_STANDING_PREVIEW_ENABLED!=='1'||!standingSubmitted||
       !env.ALPHA_V2_STANDING_PUBLIC_KEY)
      throw Error('Batch 002 protected standing authorization unavailable');
    await requireSignedDevelopmentManifest({
      manifest:standingSubmitted,publicKey:env.ALPHA_V2_STANDING_PUBLIC_KEY
    });
    const sql=postgres(env.ALPHA_V2_QUEUE.connectionString,{
      max:1,prepare:false,fetch_types:false,connect_timeout:10
    });
    try{
      // Read via a bounded, read only SECURITY DEFINER routine.
      // No broad direct SELECT rights on the protected RLS tables.
      const rows=await sql`
        select manifest,approval_commit
        from engine_v2.standing_visual_approval(${id})`;
      const canonical=x=>Array.isArray(x)?x.map(canonical):
        x&&typeof x==='object'?Object.fromEntries(
          Object.keys(x).sort().map(k=>[k,canonical(x[k])])):x;
      if(rows.length!==1||
         rows[0].approval_commit!=='7bbd819bec4971a6b465006bfae877f8ab2abbd9'||
         JSON.stringify(canonical(rows[0].manifest))!==
         JSON.stringify(canonical(standingSubmitted)))
        throw Error('Batch 002 matching protected Supabase registration unavailable');
      return standingSubmitted;
    }finally{await sql.end({timeout:5})}
  }
  const legacy = approvedBatches.get(id);
  if (legacy) return legacy;
  const read = createPinnedApprovalReader(pinnedApprovalCommits, ({commit,path}) =>
    withMikeGitHubInstallation(env, async request => {
      const file = await request('/repos/AlphaActivities/aksarbenlocksmiths/contents/' + path + '?ref=' + commit);
      if (file.type !== 'file' || file.encoding !== 'base64') throw Error('Pinned approval unavailable');
      return {commit,manifest:JSON.parse(Buffer.from(file.content,'base64').toString('utf8'))};
    }));
  const registryRead = createReusableApprovalReader({
    readRegisteredCommit: async batchId => {
      const sql = postgres(env.ALPHA_V2_QUEUE.connectionString, {max:1,prepare:false,fetch_types:false,connect_timeout:10});
      try {
        const rows = await sql`select approval_commit from engine_v2.approval_registry where batch_id = ${batchId}`;
        return rows[0]?.approval_commit;
      } finally { await sql.end({timeout:5}); }
    },
    readFileAtCommit: ({commit,path}) => withMikeGitHubInstallation(env, async request => {
      const file = await request('/repos/AlphaActivities/aksarbenlocksmiths/contents/' + path + '?ref=' + commit);
      if (file.type !== 'file' || file.encoding !== 'base64') throw Error('Registered approval unavailable');
      return {commit,manifest:JSON.parse(Buffer.from(file.content,'base64').toString('utf8'))};
    })
  });
  let manifest;
  try {
    const resolved=await (Object.hasOwn(pinnedApprovalCommits,id) ? read(id) : registryRead(id));
    manifest=resolved.manifest;
  } catch(error) {
    if(Object.hasOwn(pinnedApprovalCommits,id)||error?.message!=='Batch approval is not registered'||
       env.ALPHA_V2_STANDING_PREVIEW_ENABLED!=='1'||!standingSubmitted)throw error;
    manifest=await approvedStandingManifest({manifest:standingSubmitted,publicKey:env.ALPHA_V2_STANDING_PUBLIC_KEY});
  }
  for (const task of manifest.tasks) {
    if (task.execution?.mode === 'scoped-ai-multi') validateMultiPlan(task.execution,manifest,task.position);
    else if (manifest.batchId==='002' && task.execution?.mode==='independent-audit') {
      if(!validateBatch002AuditPlan(manifest,task.position))throw Error('Registered Batch 002 independent audit plan invalid');
    }
    else if (!approvedPatchForTask(manifest,task.position) && !approvedAnchorForTask(manifest,task.position) && !validateVerificationOnlyPlan(manifest,task.position)) throw Error('Registered batch requires explicit execution plan');
  }
  return manifest;
}
import { validateIntake } from '../dynamic-intake.mjs';
import {approvedPatchForTask,approvedPatchProposal} from '../approved-patch.mjs';
import {approvedAnchorForTask} from '../approved-ai-anchor.mjs';
import {validateVerificationOnlyPlan} from '../verification-only-plan.mjs';
import {requireBatch002ReleaseReady} from '../batch002-release-gate.mjs';
import {validateBatch002AuditPlan} from '../batch002-audit-evidence.mjs';
import {proposeScopedAnchor} from './scoped-anchor-proposal.mjs';
import { dynamicQueue } from './dynamic-queue.mjs';
import { runDynamicAssignment } from './dynamic-assignment.mjs';
import { scopedDynamicGitHub } from './dynamic-live-github.mjs';
import {scopedFreshVerification} from './verification-fresh-live.mjs';
import {awaitFreshVerification,recheckFreshVerification} from './verification-acceptance-loop.mjs';
import { publishDynamicStaging, readStagingReceipt, awaitStagingReceipt } from './dynamic-staging.mjs';
import {publishStandingStaging} from './standing-staging.mjs';
import {publishLuxuryStaging} from './luxury-staging.mjs';
import { withMikeGitHubInstallation, verifyMikeProductionGuards } from './mike-github-identity.mjs';
import { pilotCandidateDigest } from './pilot-ci-adapter.mjs';

const base = '6a0fd394602146f3de79e955143d5b39c0c14a5b';
const path = 'src/admin/Settings.tsx';
const comment = '\n// Synthetic browser smoke fixture only.\n';
const reviewed = {
  branch: { id: 28337329, updatedAt: '2026-11-29T13:48:53.979Z' },
  tag: { id: 28337691, updatedAt: '2026-11-29T14:02:20.585Z' }
};
const once = { retries: { limit: 0, delay: '1 second' }, timeout: '60 seconds' };

export class DynamicActivationOperations extends WorkerEntrypoint {
  async readSource(batchId,position,standingSubmitted=null) {
    const approved=await approvalFor(this.env,batchId,standingSubmitted);
    const execution=approved.tasks[position-1]?.execution;
    const plan=execution?.mode==='scoped-ai-multi'?validateMultiPlan(execution,approved,position):approvedPatchForTask(approved,position)??approvedAnchorForTask(approved,position);
    const sourceBase=plan?.base??(['902','903'].includes(batchId)?'8933908a8e6e7e72982985b4efb07d1fb1842eaf':base);
    const sourcePaths=plan?.targets?plan.targets.map(t=>t.path):plan?.edits?[...new Set(plan.edits.map(edit=>edit.path))]:plan?.path?[plan.path]:[path];
    return withMikeGitHubInstallation(this.env, async request => {
      const files={};
      for (const filePath of sourcePaths) {
        const file=await request('/repos/AlphaActivities/aksarbenlocksmiths/contents/' + filePath + '?ref=' + sourceBase);
        if (file.type !== 'file' || file.encoding !== 'base64') throw Error('Pinned source unavailable');
        files[filePath]=Buffer.from(file.content,'base64').toString('utf8');
      }
      return {sha:sourceBase,files};
    });
  }

  async verificationSource(batchId,position) {
    const approved=await approvalFor(this.env,batchId);
    if(approved.tasks[position-1]?.execution?.mode!=='verify-only')throw Error('Verification source not approved');
    return scopedFreshVerification(this.env,approved,reviewed).source(position);
  }
  async verificationSubmit(batchId,position) {
    const approved=await approvalFor(this.env,batchId);
    if(approved.tasks[position-1]?.execution?.mode!=='verify-only')throw Error('Verification submission not approved');
    return scopedFreshVerification(this.env,approved,reviewed).submit(position);
  }
  async verificationPoll(batchId,position,submission) {
    const approved=await approvalFor(this.env,batchId);
    if(approved.tasks[position-1]?.execution?.mode!=='verify-only')throw Error('Verification polling not approved');
    return scopedFreshVerification(this.env,approved,reviewed).poll(submission);
  }

  async submit(envelope,standingSubmitted=null) { return scopedDynamicGitHub(this.env, await approvalFor(this.env,envelope.batchId,standingSubmitted), reviewed).submit(envelope); }
  async poll(request,batchId,standingSubmitted=null) { return scopedDynamicGitHub(this.env, await approvalFor(this.env,batchId,standingSubmitted), reviewed).poll(request); }

  async publishStaging(input,batchId,standingSubmitted=null) {
    const approved=await approvalFor(this.env,batchId,standingSubmitted);
    return withMikeGitHubInstallation(this.env, request => {
      const options={
        ...input,request,approved,
        verifyGuards:()=>verifyMikeProductionGuards(request,this.env.GITHUB_APP_ID,reviewed),
        verifyAcceptance:proof=>this.poll(proof,batchId,standingSubmitted)
      };
      if(standingSubmitted){
        if(this.env.ALPHA_V2_STANDING_PREVIEW_ENABLED!=='1')throw Error('Standing publisher disabled');
        if(approved.batchId==='002')return publishLuxuryStaging({
          ...options,
          verifyStanding:manifest=>requireSignedDevelopmentManifest({
            manifest,publicKey:this.env.ALPHA_V2_STANDING_PUBLIC_KEY
          })
        });
        return publishStandingStaging({
          ...options,
          verifyStanding:manifest=>approvedStandingManifest({
            manifest,publicKey:this.env.ALPHA_V2_STANDING_PUBLIC_KEY
          })
        });
      }
      return publishDynamicStaging(options);
    });
  }
  stagingReceipt(commit) {
    return withMikeGitHubInstallation(this.env, request => readStagingReceipt(request, commit));
  }

  async confirm({ position, base, candidate, receipt }, batchId,standingSubmitted=null) {
    const digest = await pilotCandidateDigest(candidate);
    const result = await this.poll({ position, base, digest, sha: receipt.sha }, batchId,standingSubmitted);
    if (result.state !== 'passed' || result.receipt.runId !== receipt.runId ||
        result.receipt.digest !== digest) throw Error('Activation acceptance changed');
    // The quarantine commit is the smoke output. No application ref is writable here.
    return { verified: true, sha: receipt.sha, digest };
  }
}

export class DynamicActivationWorkflow extends WorkflowEntrypoint {
  async run(event, step) {
    if (this.env.WORKERS_FREE_CONFIRMED !== '1') throw Error('Activation invocation rejected');
    const manifest = typeof event.payload === 'string' ? JSON.parse(event.payload) : event.payload;
    const approved = await step.do('resolve trusted batch approval', once, () => approvalFor(this.env,manifest.batchId,manifest));
    const requiredInstanceId = manifest.batchId === '906' ? 'alpha-v2-activation-906-v2' : 'alpha-v2-activation-' + manifest.batchId + '-v1';
    if (event.instanceId !== requiredInstanceId) throw Error('Instance mismatch');
    validateIntake(manifest, approved);
    if (!approvedBatches.has(manifest.batchId)) assertExactApproval(manifest, approved);
    if(manifest.batchId==='002')requireBatch002ReleaseReady(manifest,approved);

    const useQueue = async operation => {
      const sql = postgres(this.env.ALPHA_V2_QUEUE.connectionString, {
        max: 1, prepare: false, fetch_types: false, connect_timeout: 10
      });
      try { return await operation(dynamicQueue(sql, approved)); }
      finally { await sql.end({ timeout: 3 }); }
    };
    await step.do('verify provisioned activation manifest', once,
      async () => { await useQueue(queue => queue.submit(manifest)); return true; });
    const legacyStandingScope=manifest.batchId!=='002'&&
      manifest.client==='mike'&&this.env.ALPHA_V2_STANDING_PREVIEW_ENABLED==='1'&&
      approved.tasks.length<=2&&approved.tasks.every(task=>
        task.execution?.mode==='scoped-ai-multi' &&
        task.execution.targets.every(t=>['src/admin/Entrance.tsx','src/admin/admin.css'].includes(t.path)));
    const luxuryStandingScope=manifest.batchId==='002'&&
      manifest.client==='mike'&&this.env.ALPHA_V2_STANDING_PREVIEW_ENABLED==='1'&&
      approved.tasks.length===1&&approved.tasks.every(task=>{
        const execution=task.execution;
        const items=execution?.mode==='scoped-ai-multi'?execution.targets:
          execution?.mode==='approved-edits'?execution.edits:null;
        return Array.isArray(items)&&items.length>=1&&items.length<=2&&
          items.every(t=>['src/admin/main.tsx','src/admin/admin.css'].includes(t.path));
      });
    const signedBrowserScope=legacyStandingScope||luxuryStandingScope;
    if(manifest.batchId==='002'&&!luxuryStandingScope)
      throw Error('Batch 002 protected private luxury staging path unavailable');
    const git = this.ctx.exports.DynamicActivationOperations;
    const results = [];
    for (const task of manifest.tasks) {
      const position = task.position;
      // Existing staging publisher accepts each verified candidate only when its
      // plan is a one-task, independently signed, private preview operation.
      const result = await runDynamicAssignment({
      manifest, approved, position, step,
      standingManifest:signedBrowserScope?manifest:null,
      queue: {
        claimExpected: position => useQueue(queue => queue.claimExpected(position)),
        readVerified: position => useQueue(queue => queue.readVerified(position)),
        finish: (claim, result) => useQueue(queue => queue.finish(claim, result)),
        fail: (claim, result) => useQueue(queue => queue.finish(claim, result))
      },
      transport: { submit: envelope => git.submit(envelope,manifest), poll: request => git.poll(request, manifest.batchId,manifest) },
      ports: {
        audit:task.execution?.mode==='independent-audit'?{
          // No trusted audit adapter is installed yet. Fail closed rather than
          // substituting browser simulations or an unsigned caller receipt.
          readReceipt:async()=>{throw Error('Protected independent audit reader not configured')},
          readEvidence:async()=>{throw Error('Protected independent audit evidence reader not configured')},
          readApproval:async()=>{throw Error('Protected independent audit signature reader not configured')}
        }:undefined,
        verification:task.execution?.mode==='verify-only'?{
          readSource:()=>git.verificationSource(manifest.batchId,position),
          accept:()=>awaitFreshVerification({
            approved,position,step,
            submit:()=>git.verificationSubmit(manifest.batchId,position),
            poll:submission=>git.verificationPoll(manifest.batchId,position,submission)
          }),
          recheck:async(runId,request,receipt)=>recheckFreshVerification({
            approved,position,step,receipt,
            poll:submission=>git.verificationPoll(manifest.batchId,position,submission)
          })
        }:undefined,
        readDevelopment: () => git.readSource(manifest.batchId,position,manifest),
        propose: ({ base, files }) => {
          if(task.execution?.mode==='scoped-ai-multi') return proposeScopedMulti({ai:this.env.AI,freePlanConfirmed:this.env.WORKERS_FREE_CONFIRMED==='1',approved,position,base,files});
          if (approvedPatchForTask(approved,position)) return approvedPatchProposal({approved,position,base,files});
          if (approvedAnchorForTask(approved,position)) return proposeScopedAnchor({ai:this.env.AI,freePlanConfirmed:this.env.WORKERS_FREE_CONFIRMED==='1',approved,position,base,files});
          if (manifest.batchId === '011') return proposeAssignment011({ ai: this.env.AI, freePlanConfirmed: this.env.WORKERS_FREE_CONFIRMED === '1', base, files });
          if (manifest.batchId === '901') return proposeSmokeComment({ ai: this.env.AI, freePlanConfirmed: this.env.WORKERS_FREE_CONFIRMED === '1', base, files });
          if(manifest.batchId==='002')throw Error('Batch 002 requires an independently approved proposal, never a synthetic fallback');
          const source = files[path];
          // Use a short unique anchor to stay within the shared proposal limits.
          const tail = source.slice(-256);
          return { base, edits: [{ path, before: tail, after: tail + (manifest.batchId==='903'?'\n// Alpha V2 isolated sequential validation 903 position '+position+'.\n':manifest.batchId==='902'?'\n// Alpha V2 staging validation 902.\n':comment) }] };
        },
        publishAccepted: input => git.confirm(input, manifest.batchId,manifest),
        readStagingReceipt: commit => git.stagingReceipt(commit),
        publishStaging: (signedBrowserScope||['011','902'].includes(manifest.batchId)) ? input => git.publishStaging(input,manifest.batchId,signedBrowserScope?manifest:null) : undefined,
        awaitStaging: (signedBrowserScope||['011','902'].includes(manifest.batchId)) ? commit => awaitStagingReceipt({step,commit,prefix:'batch-'+manifest.batchId+'-position-'+position,poll:sha=>git.stagingReceipt(sha)}) : undefined
      }
      });
      if (result.status==='blocked')return {status:'blocked',position,kind:result.kind};
      if (result.status !== 'verified' || result.position !== position) throw Error('Sequential assignment not verified');
      results.push(result);
    }
    return results.length === 1 ? results[0] : {status:'verified', results};
  }
}
