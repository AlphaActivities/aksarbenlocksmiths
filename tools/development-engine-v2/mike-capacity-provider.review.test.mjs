import test from 'node:test';
import assert from 'node:assert/strict';
import {collectMikeCapacity} from './mike-capacity-provider.review.mjs';
const now=()=>100000;
const good=resource=>({resource,scope:'account-wide',authoritative:true,used:1,observedAt:99999});
test('collect five trusted observations',async()=>assert.equal((await collectMikeCapacity({readProvider:good,now})).length,5));
for(const patch of [{scope:'project'},{authoritative:false},{used:-1},{used:NaN},{observedAt:1},{observedAt:100001},{resource:'wrong'}]){
 test('reject '+JSON.stringify(patch),async()=>assert.rejects(collectMikeCapacity({readProvider:r=>({...good(r),...patch}),now})));
}
test('provider failure stops collection',async()=>assert.rejects(collectMikeCapacity({readProvider:()=>{throw Error('unavailable')},now})));
