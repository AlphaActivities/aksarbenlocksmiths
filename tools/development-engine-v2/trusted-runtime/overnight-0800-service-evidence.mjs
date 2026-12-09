import {overnight0800Widths,overnight0800Colors,overnightVisualEvidenceDigest}
 from './overnight-0800-visual-evidence.mjs';

const SHA40=/^[a-f0-9]{40}$/;
const SHA64=/^[a-f0-9]{64}$/;
const UUID=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/;
const exact=(obj,keys)=>obj&&typeof obj==='object'&&!Array.isArray(obj)&&
 Object.keys(obj).sort().join('|')===keys.slice().sort().join('|');
const reject=()=>{throw Error('Private v4 visual completion evidence rejected')};

export async function validateOvernight0800ServiceEvidence({visual,candidate,staging,sourceCommit,sourceVersion}={}) {
 if(!exact(visual,['kind','passed','authentication','dataSource','assignmentId','commit',
  'version','candidateDigest','candidateSha','browserRunId','stagingRunId',
  'widths','samples','evidenceDigest'])||
  visual.kind!=='alpha-v2-service-bound-staging-visual'||visual.passed!==true||
  visual.authentication!=='private-worker-binding'||visual.dataSource!=='synthetic-queue'||
  visual.assignmentId!=='8018'||!SHA40.test(sourceCommit??'')||
  sourceCommit!=='94ec26a7f0536afd42c9a94df73162225de783b5'||
  sourceVersion!=='85c2897e-33e2-40ca-900c-b820b4cdaa9c'||
  candidate?.passed!==true||candidate?.base!==sourceCommit||
  !SHA40.test(candidate?.sha??'')||!SHA64.test(candidate?.digest??'')||
  candidate.position!==1||!Number.isSafeInteger(candidate.runId)||candidate.runId<1||
  staging?.state!=='verified'||!SHA40.test(staging.sha??'')||
  staging.sha===sourceCommit||!UUID.test(staging.version??'')||
  staging.version===sourceVersion||
  !Number.isSafeInteger(staging.runId)||staging.runId<1||
  visual.commit!==staging.sha||visual.version!==staging.version||
  visual.candidateDigest!==candidate.digest||visual.candidateSha!==candidate.sha||
  visual.browserRunId!==candidate.runId||visual.stagingRunId!==staging.runId||
  !Array.isArray(visual.widths)||visual.widths.length!==overnight0800Widths.length||
  visual.widths.some((v,i)=>v!==overnight0800Widths[i])||
  !Array.isArray(visual.samples)||visual.samples.length!==overnight0800Widths.length)
  reject();
 const colors=Object.entries(overnight0800Colors);
 for(const [i,sample] of visual.samples.entries()){
  if(!exact(sample,['width','rows'])||sample.width!==overnight0800Widths[i]||
   !Array.isArray(sample.rows)||sample.rows.length!==colors.length)reject();
  for(const [n,row] of sample.rows.entries()){
   const [kind,expected]=colors[n];
   if(!exact(row,['kind','width','color','accent','pixelDigest'])||
    row.kind!==kind||row.width!=='5px'||row.color!==expected.color||
    row.accent!==expected.accent||!SHA64.test(row.pixelDigest??''))reject();
  }
 }
 const {evidenceDigest,...unsigned}=visual;
 if(!SHA64.test(evidenceDigest??'')||
   evidenceDigest!==await overnightVisualEvidenceDigest(unsigned))reject();
 return evidenceDigest;
}
