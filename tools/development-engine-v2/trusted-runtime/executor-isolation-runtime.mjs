import {auditExecutorIsolation} from './executor-isolation-audit.mjs';
import {readMikeFullInstallation} from './mike-github-identity.mjs';
const signerRepositoryId=1485133741;

// This endpoint proves token identity and status only. The token never leaves
// the authorization header, and the response body is never returned or logged.
export async function readCloudflareRuntimeTokenId(env, fetcher = fetch) {
 const token = env.CLOUDFLARE_API_TOKEN;
 if (typeof token !== 'string' || !token) throw Error('Missing runtime Cloudflare token');
 let response;
 try {
  response = await fetcher('https://api.cloudflare.com/client/v4/user/tokens/verify', {
   headers: { Authorization: 'Bearer ' + token },
   redirect: 'error',
   signal: AbortSignal.timeout(10_000)
  });
 } catch {
  throw Error('Cloudflare runtime token verification request failed');
 }
 if (!response.ok) throw Error('Cloudflare runtime token verification HTTP ' + response.status);
 let evidence;
 try { evidence = await response.json(); }
 catch { throw Error('Invalid Cloudflare runtime token evidence'); }
 const { id, status } = evidence?.result ?? {};
 if (evidence?.success !== true || status !== 'active' || !/^[a-f0-9]{32}$/.test(id ?? '')) {
  throw Error('Cloudflare runtime token identity could not be verified');
 }
 return id;
}

// No credential values, raw responses, or externally supplied policy assertions.
export async function runExecutorIsolationAudit(env) {
 const cloudflareTokenId = await readCloudflareRuntimeTokenId(env);
 const checks = await auditExecutorIsolation({
  signerRepositoryId,
  readInstallation:()=>readMikeFullInstallation(env),
  readCloudflarePolicy:async()=>({effectivePolicyVerified:false})
 });
 return { ...checks, cloudflareTokenId };
}
