import {test} from 'node:test';
import assert from 'node:assert/strict';
import {makeMikeLiveEvidenceExport,readMikeLiveReviewConfig} from './mike-evidence-live-config.mjs';

const config = () => ({candidateAcceptanceSha:'a'.repeat(40), signerCommit:'b'.repeat(40), reviewed:{
  branch:{id:28337329,updatedAt:'2026-11-29T05:48:53.979-08:00'},
  tag:{id:28337691,updatedAt:'2026-11-29T06:02:20.585-08:00'}
}});
const flag = 'ALPHA_V2_MIKE_EVIDENCE_ENABLED';
const key = 'ALPHA_V2_MIKE_EVIDENCE_REVIEW_CONFIG';
const enabled = cfg => ({[flag]:'1',[key]:JSON.stringify(cfg)});
class FakeWorkflow { constructor(env) {this.env=env;} }
const never = () => {throw Error('unexpected side effect')};
const runtime = () => makeMikeLiveEvidenceExport({
  WorkflowEntrypoint:FakeWorkflow,postgres:never,createClient:never,openBrowser:never,fetcher:never
});

test('new export stays dormant when missing, disabled, or mistyped',async () => {
  const W=runtime();
  for(const env of [{},{[flag]:'0'}, {[flag]:1}, {[flag]:'true'}]) {
    await assert.rejects(new W(env).run({payload:{[flag]:'1',[key]:JSON.stringify(config())}},{}), /execution disabled/);
  }
});

test('enabled environment with no trusted reviewed identities fails before touching adapters', async () => {
  const W=runtime();
  await assert.rejects(new W({[flag]:'1'}).run({payload:config()},{}), /configuration unavailable/);
  await assert.rejects(new W(enabled({...config(),signerCommit:'main'})).run({},{}), /configuration invalid/);
});

test('requires exact review pins and approved branch/tag rule identities', () => {
  assert.deepEqual(readMikeLiveReviewConfig(enabled(config())),config());
  for(const change of [
    x=>{x.candidateAcceptanceSha='latest';}, x=>{x.reviewed.branch.id=28337691;},
    x=>{x.reviewed.tag.updatedAt='latest';}, x=>{x.authorizeEverything=true;},
    x=>{x.reviewed.branch.updatedAt=1;}
  ]) {
    const x=config(); change(x); assert.throws(()=>readMikeLiveReviewConfig(enabled(x)),/configuration invalid/);
  }
});

test('rejects an oversized or malformed review input', () => {
  for(const input of ['{','x'.repeat(2049)]) {
    assert.throws(()=>readMikeLiveReviewConfig({[flag]:'1',[key]:input}),/configuration/);
  }
});
