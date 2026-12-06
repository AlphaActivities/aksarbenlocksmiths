// Registration is controlled by the protected signer repository, not the executor.
export function createGitHubIndependentRegistration({readContents}) {
 if(typeof readContents!=='function') throw Error('Independent registration transport required');
 return async batchId=>{
  if(typeof batchId!=='string'||!/^[0-9]{3,12}$/.test(batchId)) throw Error('Invalid batch ID');
  const file=await readContents({repository:'AlphaActivities/alpha-v2-independent-signer',ref:'refs/heads/main',path:'approvals/'+batchId+'.json'});
  if(file===null)return null;
  if(file?.type!=='file'||file.encoding!=='base64'||typeof file.content!=='string'||file.content.length>8192)throw Error('Invalid independent registration file');
  const entry=JSON.parse(Buffer.from(file.content,'base64').toString('utf8'));
  if(entry?.version!==1||entry.repository!=='AlphaActivities/aksarbenlocksmiths'||entry.batchId!==batchId||typeof entry.commit!=='string'||!/^[a-f0-9]{40}$/.test(entry.commit))throw Error('Invalid independent registration');
  return entry.commit;
 };
}
