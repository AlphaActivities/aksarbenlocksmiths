// Batch 001 orchestration contract. No credentials, network access or implicit publishing.
const objectives = [
"Preserve Mike's existing color palette",
"Adapt Missy's notification card structure",
"Improve notification button styling",
"Implement Registering… feedback",
"Improve registered device confirmation",
"Add device identification icons",
"Improve registration refresh feedback",
"Verify existing notification functionality",
"Run responsive browser acceptance tests at 390, 820 and 1440 pixels",
"Deploy verified changes to Mike's private staging"
];
export function validatePilot(manifest) {
 if(manifest?.batchId!=='001'||manifest.client!=='mike'||manifest.kind!=='crm-notification-pilot'||manifest.policy?.productionAllowed!==false||manifest.policy?.additionalSpend!==0||manifest.policy?.allowedClient!=='mike'||manifest.policy?.noLiveCustomerDataWrites!==true||manifest.policy?.stagingOnlyAfterTests!==true||manifest.policy?.stopOnUnverifiedFailure!==true||manifest.policy?.autonomousExecutionRequired!==true||manifest.tasks?.length!==10) throw Error('Unauthorized pilot');
 for(let i=0;i<10;i++){const t=manifest.tasks[i];if(t.position!==i+1||t.objective!==objectives[i]||JSON.stringify(t.dependsOn)!==JSON.stringify(i?[i]:[]))throw Error('Unexpected pilot task');}
 return true;
}
export const allowedPaths=Object.freeze(['src/admin/Settings.tsx','src/admin/Entrance.tsx','src/admin/admin.css']);
export function validateProposal(proposal,base){
 if(!/^[a-f0-9]{40}$/.test(base)||proposal?.base!==base||!Array.isArray(proposal.edits)||!proposal.edits.length||proposal.edits.length>8)throw Error('Invalid proposal');
 let size=0;
 for(const e of proposal.edits){if(!allowedPaths.includes(e.path)||typeof e.before!=='string'||!e.before||typeof e.after!=='string'||e.before===e.after)throw Error('Invalid edit');size+=e.before.length+e.after.length;}
 if(size>16000)throw Error('Proposal too large');
 return true;
}
export function applyProposal(files,proposal,base){
 validateProposal(proposal,base);
 const result={...files};
 for(const e of proposal.edits){const s=result[e.path];if(typeof s!=='string'||s.indexOf(e.before)<0||s.indexOf(e.before)!==s.lastIndexOf(e.before))throw Error('Edit anchor missing or ambiguous');result[e.path]=s.replace(e.before,()=>e.after);}
 return result;
}
export async function executePilotStep({manifest,task,base,files,ports}){
 validatePilot(manifest);
 if(!Number.isInteger(task?.position)||task.position<1||task.position>10||task.objective!==objectives[task.position-1])throw Error('Invalid task');
 if(!/^[a-f0-9]{40}$/.test(base))throw Error('Invalid base');
 const position=task.position;
 if(position===10){
 const qa=await ports.readVerifiedAcceptance(base);
 if(qa?.sha!==base||qa.passed!==true||JSON.stringify(qa.widths)!=='[390,820,1440]'||qa.notificationsPassed!==true)throw Error('Acceptance gate failed');
 const result=await ports.deployStaging({client:'mike',sha:base});
 if(result?.sha!==base||result.verified!==true||!/^[a-f0-9]{40}$/.test(result.stagingSha??'')||
   !Number.isSafeInteger(result.runId)||result.runId<1||
   !/^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(result.version??''))throw Error('Deployment not verified');
 return {passed:true,evidence:JSON.stringify(result)};
 }
 if([1,6,8,9].includes(position)){
 const result=await ports.verify({position,sha:base});
 if(result?.sha!==base||result.passed!==true||!result.evidence)throw Error('Verification failed');
 return {passed:true,evidence:JSON.stringify(result)};
 }
 const saved = position === 2 && ports.reuseCandidate ? await ports.reuseCandidate(base) : null;
 const output = saved?.candidate ?? applyProposal(files,await ports.propose({objective:task.objective,base,files}),base);
 const candidate = Object.fromEntries(Object.entries(output).filter(([path, content]) => content !== files[path]));
 if (!Object.keys(candidate).length || Object.entries(candidate).some(([path, content]) =>
   !allowedPaths.includes(path) || typeof content !== 'string' || !content.trim())) throw Error('Candidate scope rejected');
 const checked=await ports.testCandidate({position,base,candidate,savedReceipt:saved?.receipt});
 if(checked?.passed!==true||!checked.evidence)throw Error('Candidate rejected');
 const published=await ports.publishDevelopment({base,candidate,allowedPaths,acceptance:checked.evidence});
 if(!/^[a-f0-9]{40}$/.test(published?.sha)||published.sha===base)throw Error('Publish not verified');
 const result=await ports.verify({position,sha:published.sha});
 if(result?.sha!==published.sha||result.passed!==true||!result.evidence)throw Error('Published candidate not verified');
 return {passed:true,evidence:JSON.stringify({
   position,sourceSha:base,publishedSha:published.sha,acceptance:checked.evidence,verification:result.evidence
 })};
}
