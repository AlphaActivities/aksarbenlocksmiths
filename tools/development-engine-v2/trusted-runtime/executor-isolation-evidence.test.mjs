import test from 'node:test';
import assert from 'node:assert/strict';
import {readFullInstallationEvidence} from './executor-isolation-evidence.mjs';
import {readMikeFullInstallation} from './mike-github-identity.mjs';
import {generateKeyPairSync} from 'node:crypto';
test('full evidence includes every repository',async()=>{
 const r=await readFullInstallationEvidence({installation:{repository_selection:'selected',permissions:{contents:'write'}},request:async()=>({total_count:2,repositories:[{id:1},{id:2}]})});
 assert.deepEqual(r.repositoryIds,[1,2]);assert.equal(r.complete,true);
});
test('incomplete evidence rejected',async()=>assert.rejects(readFullInstallationEvidence({installation:{},request:async()=>({total_count:1,repositories:[]})})));
test('audit uses full installation token and revokes it',async()=>{
 const {privateKey}=generateKeyPairSync('rsa',{modulusLength:2048});
 const calls=[];
 const result=await readMikeFullInstallation({GITHUB_APP_ID:'123',GITHUB_APP_INSTALLATION_ID:'456',GITHUB_APP_PRIVATE_KEY:privateKey.export({type:'pkcs8',format:'pem'})},{fetcher:async(url,opts)=>{
 calls.push([new URL(url).pathname,opts.method,opts.body]);
 const path=new URL(url).pathname;
 if(path.endsWith('/access_tokens')) return Response.json({token:'fixture',permissions:{contents:'write',metadata:'read'}});
 if(path==='/installation/token') return new Response(null,{status:204});
 if(path==='/installation/repositories') return Response.json({total_count:1,repositories:[{id:1031468590}]});
 return Response.json({app_id:123,account:{id:208182325},repository_selection:'selected',permissions:{contents:'write',metadata:'read'}});
 }});
 assert.deepEqual(result.repositoryIds,[1031468590]);
 assert.deepEqual(calls[1],['/app/installations/456/access_tokens','POST',undefined]);
 assert.deepEqual(calls.at(-1),['/installation/token','DELETE',undefined]);
 assert.equal(JSON.stringify(result).includes('fixture'),false);
});
