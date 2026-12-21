import test from 'node:test';
import assert from 'node:assert/strict';
import {assessRecovery} from './mike-evidence-recovery-contract.mjs';
function fixture(){
 const original={assignment_id:'8019',instance_id:'original',manifest_digest:'manifest',signer_commit:'signer'};
 return {original,completion:null,provider:{state:'instance_not_found',instanceId:'original'},grant:{verified:true,revoked:false,scope:'mike-private-staging',additionalSpend:0,production:false,assignmentId:'8019',originalInstanceId:'original',originalManifestDigest:'manifest',originalSignerCommit:'signer',notBefore:'2026-12-16T00:00:00Z',expiresAt:'2026-12-17T00:00:00Z'},evidence:{verified:true,viewport:390,phase:'before',manifestDigest:'manifest',sha256:'a'.repeat(64)},now:Date.parse('2026-12-16T12:00:00Z')};
}
test('eligible only with all required verified inputs',()=>assert.equal(assessRecovery(fixture()).eligible,true));
for(const [name,mutate] of [
 ['expired',x=>x.now=Date.parse(x.grant.expiresAt)],
 ['revoked',x=>x.grant.revoked=true],
 ['unverified grant',x=>x.grant.verified=false],
 ['wrong assignment',x=>x.grant.assignmentId='8020'],
 ['wrong original signer',x=>x.grant.originalSignerCommit='other'],
 ['production',x=>x.grant.production=true],
 ['spending',x=>x.grant.additionalSpend=1],
 ['existing receipt',x=>x.completion={}],
 ['unknown receipt state',x=>delete x.completion],
 ['live instance',x=>x.provider.state='running'],
 ['unverified evidence',x=>x.evidence.verified=false],
 ['wrong evidence manifest',x=>x.evidence.manifestDigest='other'],
 ['invalid hash',x=>x.evidence.sha256='bad']
]) test('rejects '+name,()=>{const x=fixture();mutate(x);assert.equal(assessRecovery(x).eligible,false);});
