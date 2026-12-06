import test from 'node:test';
import assert from 'node:assert/strict';
import {createIndependentApprovalAgreement} from './independent-approval-agreement.mjs';
const commit='a'.repeat(40), approval={commit,manifest:{batchId:'907'}};
test('requires independent agreement before returning signed approval',async()=>{
 const read=createIndependentApprovalAgreement({readSignedApproval:async()=>approval,readIndependentCommit:async()=>commit});
 assert.equal(await read('907'),approval);
 await assert.rejects(read('908'),/disagreement/);
});
test('rejects missing or conflicting independent registration',async()=>{
 for(const registered of [null,'b'.repeat(40)]){
 const read=createIndependentApprovalAgreement({readSignedApproval:async()=>approval,readIndependentCommit:async()=>registered});
 await assert.rejects(read('907'),/missing|disagreement/);
 }
});
test('rejects signed reader failures and invalid IDs',async()=>{
 const read=createIndependentApprovalAgreement({readSignedApproval:async()=>{throw Error('Invalid approval signature')},readIndependentCommit:async()=>commit});
 await assert.rejects(read('907'),/Invalid approval signature/);
 await assert.rejects(read('../907'),/Invalid batch ID/);
});
