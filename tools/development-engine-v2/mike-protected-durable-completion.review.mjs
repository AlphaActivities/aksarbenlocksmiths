// Review-only integration of the protected signer and restricted SQL finisher.
// No production binding or deployed HTTP entrypoint. Fail closed before
// storage writes if the protected signer grant has expired or was revoked.
import {makeMikeRecoveryDatabasePorts} from './mike-recovery-database.review.mjs';
import {makeMikeProtectedSignerReaders} from './mike-protected-signer-source.review.mjs';
import {makeProtectedMikePlanPorts} from './mike-protected-plan-ports.review.mjs';
import {makeMikeDurableRecoveryFinisher} from './mike-durable-recovery-finish.review.mjs';
import {decodeMikePngPixels} from './mike-png-pixels.review.mjs';
import {makeMikePrivateReceiptStore} from './mike-private-receipt-store.review.mjs';
export function composeProtectedMikeDurableCompletion(env,deps){
 if(env?.ALPHA_V2_MIKE_EVIDENCE_ENABLED!=='1')throw Error('Mike private completion disabled');
 for(const key of ['postgres','fetchGitHubAuthenticated','fetchStorageAuthenticated','estimate','authenticateCapture'])
  if(typeof deps?.[key]!=='function')throw Error('Missing verified private completion port '+key);
 if(typeof deps?.storage?.get!=='function')throw Error('Missing private screenshot storage');
 // The reviewed decoder is bound internally. Caller supplied decoder callbacks
 // are never authoritative and cannot mark corrupt PNG bytes as valid.
 const receiptStorage=makeMikePrivateReceiptStore({fetchAuthenticated:deps.fetchStorageAuthenticated});
 const database=makeMikeRecoveryDatabasePorts(env,deps.postgres);
 const signer=makeMikeProtectedSignerReaders({fetchAuthenticated:deps.fetchGitHubAuthenticated});
 const verified=makeProtectedMikePlanPorts({
   ...signer,readOriginal:database.readOriginal,
   estimate:deps.estimate,now:deps.now
 });
 return async input=>{
  const plan=await verified.resolveVerifiedPlan(input);
  const finisher=makeMikeDurableRecoveryFinisher({
   storage:deps.storage,
   authenticateCapture:deps.authenticateCapture,
   decodePng:decodeMikePngPixels,
   putReceiptIfAbsent:receiptStorage.putReceiptIfAbsent,
   readReceipt:receiptStorage.readReceipt,
   // Internal restricted database identities only, caller provided
   // finish/verifyCompletion functions are explicitly ignored.
   finish:database.finish,
   verifyCompletion:database.verifyCompletion,
   verifyAuthorization:()=>verified.verifyAuthorization(input,plan)
  });
  return finisher(input);
 };
}
