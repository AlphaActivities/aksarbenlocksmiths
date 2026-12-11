import test from 'node:test';
import assert from 'node:assert/strict';
import {verifyMikeEvidenceReadScope,makeMikeEvidenceReader} from './mike-evidence-read-permissions.mjs';
const permissions={actions:'read',statuses:'read',metadata:'read'};
const repositories={total_count:1,repositories:[{id:1031468590}]};
const path='/repos/AlphaActivities/aksarbenlocksmiths/actions/runs/123/jobs?per_page=100';
test('accept exact read scope and reject excess privileges',()=>{
  assert.doesNotThrow(()=>verifyMikeEvidenceReadScope(permissions,repositories));
  for(const p of [{...permissions,contents:'write'},{...permissions,actions:'write'},{actions:'read'},{...permissions,metadata:'write'}]) assert.throws(()=>verifyMikeEvidenceReadScope(p,repositories));
  for(const r of [{total_count:2,repositories:repositories.repositories},{total_count:1,repositories:[{id:1}]}]) assert.throws(()=>verifyMikeEvidenceReadScope(permissions,r));
});
test('reader permits only exact GET evidence paths',async()=>{
  let calls=0;
  const read=makeMikeEvidenceReader(fn=>fn({permissions,repositories,request:(p,m)=>{calls++;assert.equal(m,'GET');return p;}}));
  assert.equal(await read(path),path);
  for(const p of [path+'&page=2','/repos/other/repo/actions/runs/123','/repos/AlphaActivities/aksarbenlocksmiths/git/refs/heads/main']) await assert.rejects(read(p));
  assert.equal(calls,1);
});
test('invalid installation cannot reach request',async()=>{
  const read=makeMikeEvidenceReader(fn=>fn({permissions:{...permissions,actions:'write'},repositories,request:()=>assert.fail('unexpected request')}));
  await assert.rejects(read(path),/read-only evidence identity/);
});
