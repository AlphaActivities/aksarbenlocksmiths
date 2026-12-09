export const overnight0800Widths=Object.freeze([390,820,1440]);
export const overnight0800Colors=Object.freeze({
 urgent:Object.freeze({accent:'#ffb4b4',color:'rgb(255, 180, 180)'}),
 due:Object.freeze({accent:'#ffda94',color:'rgb(255, 218, 148)'}),
 scheduled:Object.freeze({accent:'#b1d9ff',color:'rgb(177, 217, 255)'})
});
const digest=/^[a-f0-9]{64}$/;
const keys=(value,expected)=>value&&typeof value==='object'&&!Array.isArray(value)&&
 Object.keys(value).sort().join('|')===expected.split('|').sort().join('|');

export async function overnightVisualEvidenceDigest(proof) {
 const bytes=new TextEncoder().encode(JSON.stringify(proof));
 return [...new Uint8Array(await crypto.subtle.digest('SHA-256',bytes))]
  .map(byte=>byte.toString(16).padStart(2,'0')).join('');
}

export async function validateOvernight0800VisualEvidence({live,browser,staging}) {
 if(!keys(live,'kind|passed|ownerAuthenticated|assignmentId|commit|version|candidateDigest|candidateSha|browserRunId|stagingRunId|widths|samples|evidenceDigest')||
    live.kind!=='alpha-v2-authenticated-staging-visual'||live.passed!==true||live.ownerAuthenticated!==true||
    live.assignmentId!=='8018'||live.commit!==staging.sha||live.version!==staging.version||
    live.candidateDigest!==browser.digest||live.candidateSha!==browser.sha||
    live.browserRunId!==browser.runId||live.stagingRunId!==staging.runId||
    !Array.isArray(live.widths)||live.widths.length!==overnight0800Widths.length||
    live.widths.some((width,i)=>width!==overnight0800Widths[i])||
    !Array.isArray(live.samples)||live.samples.length!==overnight0800Widths.length)
  throw Error('Authenticated staging browser acceptance does not match');
 const colors=Object.entries(overnight0800Colors);
 for(const [index,sample] of live.samples.entries()){
  if(!keys(sample,'width|rows')||sample.width!==overnight0800Widths[index]||
     !Array.isArray(sample.rows)||sample.rows.length!==colors.length)
   throw Error('Authenticated staging viewport evidence does not match');
  for(const [i,row] of sample.rows.entries()){
   const [kind,expected]=colors[i];
   if(!keys(row,'kind|width|color|accent|pixelDigest')||row.kind!==kind||row.width!=='5px'||
      row.color!==expected.color||row.accent!==expected.accent||!digest.test(row.pixelDigest??''))
    throw Error('Authenticated staging accent evidence does not match');
  }
 }
 const {evidenceDigest,...proof}=live;
 if(!digest.test(evidenceDigest??'')||evidenceDigest!==await overnightVisualEvidenceDigest(proof))
  throw Error('Authenticated staging evidence digest does not match');
 return evidenceDigest;
}
