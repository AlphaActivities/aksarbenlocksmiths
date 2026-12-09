import {approvedPatchProposal} from '../approved-patch.mjs';
import fixture from '../requests/overnight-0800-disabled-registration.review.json' with {type:'json'};
import {pilotCandidateDigest} from './pilot-ci-adapter.mjs';

const path='src/admin/admin.css';
const manifestDigest='940b7695ffa0d1ce3bc83b451035c8a34292b92d38e8889683dbee7309c705d7';
export async function prepareOvernight0800Candidate({registration,grant,files,now}) {
 const manifest=fixture.manifest;
 const execution=manifest.tasks[0].execution;
 if(registration?.registrationVerified!==true||registration.batchId!=='0800'||
    registration.manifestDigest!==manifestDigest||registration.firstAssignmentId!==8018||registration.taskCount!==1||
    registration.sourceCommit!==execution.base||registration.sourceRef!=='preview/cloudflare'||
    registration.allowedPaths?.length!==1||registration.allowedPaths[0]!==path||
    grant?.verified!==true||grant.revoked!==false||grant.batchId!=='0800'||
    grant.manifestDigest!==registration.manifestDigest||grant.firstAssignmentId!==8018||
    grant.taskCount!==1||grant.productionAllowed!==false||grant.additionalSpend!==0||
    !Number.isFinite(now)||!Number.isFinite(grant.windowStart)||!Number.isFinite(grant.windowEnd)||
    !Number.isFinite(grant.expiresAt)||now<grant.windowStart||now>=grant.windowEnd||now>=grant.expiresAt)
  throw Error('Independent 8018 candidate scope rejected');
 if(!files||Object.keys(files).join(',')!==path||typeof files[path]!=='string') throw Error('Unexpected 8018 source');
 const {before,after}=execution.edits[0];
 if(files[path].split(before).length!==2||files[path].includes(after))
  throw Error('Exact 8018 source anchor unavailable');
 const proposal=approvedPatchProposal({approved:manifest,position:1,base:execution.base,files});
 if(proposal?.edits?.length!==1||proposal.edits[0].path!==path||
    proposal.edits[0].before!==before||proposal.edits[0].after!==after)
  throw Error('Unexpected 8018 patch plan');
 const candidate={[path]:files[path].replace(before,()=>after)};
 return {base:execution.base,digest:await pilotCandidateDigest(candidate),candidate};
}
