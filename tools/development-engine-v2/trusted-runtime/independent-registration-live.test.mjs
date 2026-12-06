import test from 'node:test';
import assert from 'node:assert/strict';
import {createGitHubIndependentRegistration} from './github-independent-registration.mjs';
test('protected main rejects unknown identifier and retrieves approved synthetic registration',async()=>{
 const read=createGitHubIndependentRegistration({readContents:async ({repository,path,ref})=>{
  const response=await fetch(`https://api.github.com/repos/${repository}/contents/${path}?ref=${encodeURIComponent(ref)}`,{headers:{Accept:'application/vnd.github+json'},redirect:'error',signal:AbortSignal.timeout(15000)});
  if(response.status===404)return null;
  if(!response.ok)throw Error('Registration read failed: '+response.status);
  return response.json();
 }});
 assert.equal(await read('999999999999'),null);
 assert.equal(await read('907'),'b6698fc7d43c1747b4a6bad768ebb81320c04169');
});
