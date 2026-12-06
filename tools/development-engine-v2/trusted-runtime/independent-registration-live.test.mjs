import test from 'node:test';
import assert from 'node:assert/strict';
import {createGitHubIndependentRegistration} from './github-independent-registration.mjs';
test('protected main rejects unregistered synthetic identifier',async()=>{
 const read=createGitHubIndependentRegistration({readContents:async ({repository,path,ref})=>{
  const response=await fetch(`https://api.github.com/repos/${repository}/contents/${path}?ref=${encodeURIComponent(ref)}`,{headers:{Accept:'application/vnd.github+json'},redirect:'error',signal:AbortSignal.timeout(15000)});
  if(response.status===404)return null;
  if(!response.ok)throw Error('Registration read failed: '+response.status);
  return response.json();
 }});
 assert.equal(await read('999999999999'),null);
});
