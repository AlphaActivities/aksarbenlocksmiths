import test from 'node:test';
import assert from 'node:assert/strict';
import {overnight0800Colors,overnightVisualEvidenceDigest}
 from './overnight-0800-visual-evidence.mjs';
import {validateOvernight0800ServiceEvidence} from './overnight-0800-service-evidence.mjs';

const sourceCommit='94ec26a7f0536afd42c9a94df73162225de783b5';
const sourceVersion='85c2897e-33e2-40ca-900c-b820b4cdaa9c';
const finalCommit='a'.repeat(40),finalVersion='11111111-2222-3333-4444-555555555555';
const widths=[390,820,1440];
const candidate={passed:true,base:sourceCommit,sha:'c'.repeat(40),
 digest:'d'.repeat(64),position:1,runId:123};
const staging={state:'verified',sha:finalCommit,version:finalVersion,runId:124};
async function fixture(){
 const proof={kind:'alpha-v2-service-bound-staging-visual',passed:true,
  authentication:'private-worker-binding',dataSource:'synthetic-queue',assignmentId:'8018',
  commit:finalCommit,version:finalVersion,candidateDigest:candidate.digest,
  candidateSha:candidate.sha,browserRunId:123,stagingRunId:124,widths:[...widths],
  samples:widths.map(width=>({width,rows:Object.entries(overnight0800Colors).map(
   ([kind,color])=>({kind,width:'5px',color:color.color,accent:color.accent,
    pixelDigest:'e'.repeat(64)}))}))};
 return {visual:{...proof,evidenceDigest:await overnightVisualEvidenceDigest(proof)},
  candidate:structuredClone(candidate),staging:structuredClone(staging),
  sourceCommit,sourceVersion};
}
test('real service evidence accepts only exact synthetic, 5px, three-width border sample receipts',async()=>{
 const f=await fixture();
 assert.equal(await validateOvernight0800ServiceEvidence(f),f.visual.evidenceDigest);
});
const changes={
 wrongMethod:f=>f.visual.authentication='owner-cookie',
 customerData:f=>f.visual.dataSource='live-customer',
 unrelatedAssignment:f=>f.visual.assignmentId='8019',
 wrongDeployment:f=>f.visual.version='22222222-3333-4444-5555-666666666666',
 unchangedSourceDeployment:f=>f.staging.sha=sourceCommit,
 unchangedVersionDeployment:f=>f.staging.version=sourceVersion,
 wrongSource:f=>f.sourceCommit='a'.repeat(40),
 wrongCandidate:f=>f.candidate.digest='f'.repeat(64),
 missingViewport:f=>f.visual.widths.pop(),
 wrongAccent:f=>f.visual.samples[0].rows[0].accent='#000000',
 thinStripe:f=>f.visual.samples[2].rows[2].width='3px',
 absentCrop:f=>f.visual.samples[1].rows[1].pixelDigest='bad',
 wrongRun:f=>f.visual.stagingRunId=1,
 forgedOwner:f=>f.visual.ownerAuthenticated=true,
 changedOrder:f=>f.visual.samples.reverse()
};
for(const [name,modify] of Object.entries(changes))
 test('rejects altered synthetic evidence even if its hash is recomputed: '+name,async()=>{
  const f=await fixture();modify(f);
  const {evidenceDigest,...proof}=f.visual;
  f.visual.evidenceDigest=await overnightVisualEvidenceDigest(proof);
  await assert.rejects(validateOvernight0800ServiceEvidence(f),/rejected/);
 });
test('rejects forged evidence digest with correct visual fields',async()=>{
 const f=await fixture();
 f.visual.evidenceDigest='0'.repeat(64);
 await assert.rejects(validateOvernight0800ServiceEvidence(f),/rejected/);
});
