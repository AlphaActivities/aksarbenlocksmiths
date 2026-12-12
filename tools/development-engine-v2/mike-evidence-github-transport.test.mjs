import test from 'node:test';
import assert from 'node:assert/strict';
import {makeMikeScopedGitHubTransport} from './mike-evidence-github-transport.mjs';
const root='/repos/AlphaActivities/aksarbenlocksmiths',sha='a'.repeat(40);
function fixture(){
 const calls=[];
 const request=makeMikeScopedGitHubTransport({
 withInstallation:fn=>fn((...args)=>{calls.push(['installation',...args]);return 'content';}),
 readEvidence:path=>{calls.push(['evidence',path]);return 'evidence';}
 });
 return {calls,request};
}
test('routes content and evidence to separate capabilities',async()=>{
 const {calls,request}=fixture();
 assert.equal(await request(root+'/commits/'+sha),'content');
 assert.equal(await request(root+'/actions/runs/123/jobs?per_page=100'),'evidence');
 assert.equal(await request(root+'/commits/'+sha+'/statuses?per_page=100'),'evidence');
 assert.deepEqual(calls.map(x=>x[0]),['installation','evidence','evidence']);
});
test('permits only exact nonforced staging update',async()=>{
 const {calls,request}=fixture();
 const path=root+'/git/refs/heads/preview/cloudflare';
 await request(path,{method:'PATCH',body:{sha,force:false}});
 assert.deepEqual(calls,[['installation',path,'PATCH',{sha,force:false}]]);
});
test('rejects out of scope requests before contacting providers',async()=>{
 const {calls,request}=fixture();
 for(const [path,options] of [
 [root+'/git/refs/heads/main',{method:'PATCH',body:{sha,force:false}}],
 [root+'/git/refs/heads/preview/cloudflare',{method:'PATCH',body:{sha,force:true}}],
 [root+'/git/refs/heads/preview/cloudflare',{method:'PATCH',body:{sha,force:false,extra:true}}],
 [root+'/actions/runs/123',{method:'DELETE'}],
 [root+'/actions/runs/123',{body:{}}],
 [root+'/commits/'+sha+'?extra=1',{}],
 ['/repos/other/repo/commits/'+sha,{}]
 ]) await assert.rejects(request(path,options),/outside/);
 assert.deepEqual(calls,[]);
});
