import test from 'node:test';
import assert from 'node:assert/strict';
import { inspectFreshMikeBaseline } from './mike-fresh-baseline-intake.review.mjs';

const identity = {commit:'5881856e33b53e849c36d0ba1b9c598ed49f4388',version:'299e989c-7101-4cc1-821a-489c1d0f9954',scope:'mike-private-staging',syntheticFixture:true};

for (const [field,value] of Object.entries({commit:'wrong',version:'wrong',scope:'production',syntheticFixture:false})) {
  test('rejects incorrect '+field+' before reading captures', async () => {
    let reads=0;
    await assert.rejects(inspectFreshMikeBaseline({
      readPreviewIdentity:async()=>({...identity,[field]:value}),
      readCapture:async()=>{reads++;throw new Error('unexpected read');}
    }), /Unexpected private baseline identity/);
    assert.equal(reads,0);
  });
}

for (const bytes of [undefined, 'not bytes', new Uint8Array(23), new Uint8Array(16000001)]) {
  test('rejects missing or out of bounds capture bytes', async () => {
    const requested=[];
    await assert.rejects(inspectFreshMikeBaseline({
      readPreviewIdentity:async()=>identity,
      readCapture:async width=>{requested.push(width);return {bytes};}
    }), /Invalid capture bytes/);
    assert.deepEqual(requested,[390]);
  });
}

test('propagates capture provider failure without continuing',async()=>{
  const requested=[];
  await assert.rejects(inspectFreshMikeBaseline({
    readPreviewIdentity:async()=>identity,
    readCapture:async width=>{requested.push(width);throw new Error('provider unavailable');}
  }), /provider unavailable/);
  assert.deepEqual(requested,[390]);
});
