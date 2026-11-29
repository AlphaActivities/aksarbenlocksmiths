import assert from 'node:assert/strict';
import test from 'node:test';
import { readMikeStagingDeployment } from './trusted-runtime/pilot-stage-evidence.mjs';

const commit = 'a'.repeat(40);
const version = 'aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee';
const record = { creator:{login:'github-actions[bot]'},state:'success',context:'alpha-v2/mike-private-staging',
  description:'aksarben-admin-review '+version+' access=required',
  target_url:'https://github.com/AlphaActivities/aksarbenlocksmiths/actions/runs/70' };
const run = { id:70,head_sha:commit,head_branch:'preview/cloudflare',event:'push',
  path:'.github/workflows/cloudflare-staging.yml',status:'completed',conclusion:'success',
  repository:{full_name:'AlphaActivities/aksarbenlocksmiths'} };
const access = () => new Response(null,{status:302,headers:{location:'https://team.cloudflareaccess.com/cdn-cgi/access/login/app'}});

function read(frames) {
  return readMikeStagingDeployment(commit, async (_url, opts) => {
    assert.equal(opts.redirect,'manual');
    const item = frames.shift();
    assert(item);
    return item;
  });
}

test('reads exact staging commit, active release version, and live Access protection', async () => {
  assert.deepEqual(await read([Response.json([record]),Response.json(run),access()]),
    {status:'success',stagingSha:commit,worker:'aksarben-admin-review',version,runId:70,accessRequired:true});
});
test('does not verify stale deployment evidence or a public staging response', async () => {
  assert.deepEqual(await read([Response.json([record]),Response.json({...run,head_sha:'b'.repeat(40)})]),{status:'failed'});
  assert.deepEqual(await read([Response.json([record]),Response.json(run),new Response()]),{status:'failed'});
});
test('transient GitHub evidence limits leave the durable workflow pending', async () => {
  assert.deepEqual(await read([new Response(null,{status:429})]),{status:'pending'});
});
