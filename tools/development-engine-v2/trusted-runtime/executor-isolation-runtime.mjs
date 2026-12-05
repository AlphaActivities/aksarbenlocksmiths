import {auditExecutorIsolation} from './executor-isolation-audit.mjs';
import {readMikeFullInstallation} from './mike-github-identity.mjs';
const signerRepositoryId=1485133741;
// No credential values, raw responses, or externally supplied policy assertions.
export async function runExecutorIsolationAudit(env) {
 return auditExecutorIsolation({
  signerRepositoryId,
  readInstallation:()=>readMikeFullInstallation(env),
  readCloudflarePolicy:async()=>({effectivePolicyVerified:false})
 });
}
