import {readFile,writeFile} from 'node:fs/promises';
import {browserPinnedApproval} from './browser-pinned-approval.mjs';
import {verifyStandingBrowserCandidate} from './browser-standing-approval.mjs';
import {validateDynamicEnvelope} from './trusted-runtime/dynamic-ci-adapter.mjs';

export async function resolveBrowserCandidate(candidate, trustedCheckout, readApproval=browserPinnedApproval) {
  const {manifest,commit}=candidate?.standingManifest
    ?await verifyStandingBrowserCandidate(candidate)
    :await readApproval(candidate.batchId,trustedCheckout);
  await validateDynamicEnvelope(candidate,manifest);
  const task=manifest.tasks[candidate.position-1];
  const base=task.execution?.base;
  if (!/^[a-f0-9]{40}$/.test(base??'') || candidate.base!==base) throw Error('Candidate base differs from approved execution plan');
  return {manifest,commit,base};
}
if (process.argv[1] && import.meta.url===new URL('file:'+process.argv[1]).href) {
  const [request,checkout,output]=process.argv.slice(2);
  const candidate=JSON.parse(await readFile(request,'utf8'));
  const {manifest,base}=await resolveBrowserCandidate(candidate,checkout);
  await writeFile(output,JSON.stringify(manifest),{flag:'wx'});
  console.log(base);
}
