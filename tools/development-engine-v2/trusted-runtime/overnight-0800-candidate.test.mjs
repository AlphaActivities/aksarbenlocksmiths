import assert from 'node:assert/strict';
import test from 'node:test';
import fixture from '../requests/overnight-0800-disabled-registration.review.json' with {type:'json'};
import {prepareOvernight0800Candidate} from './overnight-0800-candidate.mjs';

const {base,edits:[{path,before,after}]}=fixture.manifest.tasks[0].execution;
const manifestDigest='940b7695ffa0d1ce3bc83b451035c8a34292b92d38e8889683dbee7309c705d7';
const now=Date.parse('2026-12-08T12:00:00Z');
const input={
 registration:{registrationVerified:true,batchId:'0800',firstAssignmentId:8018,taskCount:1,
  manifestDigest,sourceCommit:base,sourceRef:'preview/cloudflare',allowedPaths:[path]},
 grant:{verified:true,revoked:false,batchId:'0800',taskCount:1,firstAssignmentId:8018,manifestDigest,
  productionAllowed:false,additionalSpend:0,windowStart:now-1,windowEnd:now+1,expiresAt:now+10},
 files:{[path]:'.c1-queue-group {\n'+before+'\n}'},
 now
};

test('8018 candidate changes only the exact approved CSS declaration',async()=>{
 const result=await prepareOvernight0800Candidate(input);
 assert.equal(result.base,base);
 assert.match(result.digest,/^[0-9a-f]{64}$/);
 assert.deepEqual(result.candidate,{[path]:'.c1-queue-group {\n'+after+'\n}'});
});
test('8018 candidate rejects stale or mismatched permission and ambiguous anchors',async()=>{
 for(const mutate of [
  x=>x.grant.revoked=true,x=>x.now=x.grant.windowEnd,x=>x.registration.manifestDigest='a'.repeat(64),
  x=>x.files[path]=before+before,x=>x.files[path]=after,x=>x.files['unexpected.css']=''
 ]){
  const request=structuredClone(input);
  mutate(request);
  await assert.rejects(prepareOvernight0800Candidate(request));
 }
});
