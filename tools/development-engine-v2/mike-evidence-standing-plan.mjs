import {assignmentEvidencePrefix} from './assignment-evidence-storage-keys.mjs';

const sha = /^[a-f0-9]{40}$/;
const digest = /^[a-f0-9]{64}$/;
const uuid = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/;
const encoder = new TextEncoder();

// The pinned public key and signer commit come from trusted configuration.
// Signature covers the exact manifest bytes, including both eligible plans.
export async function verifyMikeStandingIntent({manifestBytes, signature, publicKey, signerCommit,
  readRevocations, readVerifiedPredecessor, intent, now = Date.now()}) {
  if (!(manifestBytes instanceof Uint8Array) || manifestBytes.length > 32768 ||
      !(signature instanceof Uint8Array) || signature.length !== 64 ||
      publicKey?.type !== 'public' || publicKey.algorithm?.name !== 'Ed25519' ||
      !sha.test(signerCommit ?? '') || typeof readRevocations !== 'function') {
    throw Error('Trusted standing grant inputs required');
  }
  const manifest = Uint8Array.from(manifestBytes);
  if (!await crypto.subtle.verify('Ed25519', publicKey, signature, manifest)) {
    throw Error('Mike standing grant signature invalid');
  }
  const grant = JSON.parse(new TextDecoder('utf-8', {fatal: true}).decode(manifest));
  if (grant.kind !== 'alpha-v2-mike-staging-evidence-v1' || grant.client !== 'mike' ||
      grant.repository !== 'AlphaActivities/aksarbenlocksmiths' || grant.branch !== 'preview/cloudflare' ||
      grant.productionAllowed !== false || grant.customerDataAccess !== false || grant.additionalSpendCents !== 0 ||
      !uuid.test(grant.grantId ?? '') || !Number.isSafeInteger(grant.validFrom) ||
      !Number.isSafeInteger(grant.expiresAt) || now < grant.validFrom || now >= grant.expiresAt ||
      !Array.isArray(grant.plans) || grant.plans.length !== 2 ||
      !['8019', '8020'].every(id => grant.plans.filter(plan => plan?.assignmentId === id).length === 1)) {
    throw Error('Mike standing grant scope invalid');
  }
  const revocations = await readRevocations();
  if (!Array.isArray(revocations) || revocations.some(id => typeof id !== 'string') ||
      revocations.includes(grant.grantId)) throw Error('Mike standing grant revoked or revocations unavailable');

  const {assignmentId, manifestDigest} = intent ?? {};
  assignmentEvidencePrefix(assignmentId);
  if (!digest.test(manifestDigest ?? '') ||
      intent.signerCommit !== signerCommit) throw Error('Mike standing registration differs');
  const plan = grant.plans.find(item => item.assignmentId === assignmentId);
  const planBytes = encoder.encode(JSON.stringify([grant.grantId, plan]));
  const actual = Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', planBytes)),
    byte => byte.toString(16).padStart(2, '0')).join('');
  if (actual !== manifestDigest || !sha.test(plan.before?.commit ?? '') ||
      !sha.test(plan.candidateSha ?? '') || !Number.isSafeInteger(plan.browserRunId) || plan.browserRunId < 1) {
    throw Error('Mike standing plan does not match registration');
  }
  let before = plan.before;
  if (assignmentId === '8020') {
    if (before.predecessorAssignmentId !== '8019' || Object.hasOwn(before, 'version') ||
        typeof readVerifiedPredecessor !== 'function') {
      throw Error('8020 requires a verified 8019 predecessor');
    }
    const predecessor = await readVerifiedPredecessor({
      assignmentId: '8019', signerCommit, expectedCommit: before.commit
    });
    if (predecessor?.verified !== true || predecessor.assignmentId !== '8019' ||
        predecessor.signerCommit !== signerCommit || predecessor.commit !== before.commit ||
        !uuid.test(predecessor.version ?? '')) throw Error('8020 predecessor receipt differs from signed plan');
    before = {commit: before.commit, version: predecessor.version};
  }
  if (!uuid.test(before.version ?? '')) throw Error('Mike staging baseline version invalid');
  return Object.freeze({
    assignmentId, manifestDigest, client: 'mike', productionAllowed: false,
    customerDataAccess: false, additionalSpendCents: 0, signerCommit,
    before: Object.freeze({commit: before.commit, version: before.version}),
    candidateSha: plan.candidateSha, browserRunId: plan.browserRunId
  });
}

// A registered plan additionally requires the exact durable lease. A verified
// intent on its own never authorizes browser work or a staging promotion.
export async function verifyMikeStandingPlan({registration, ...options}) {
  if (!uuid.test(registration?.lease ?? '')) throw Error('Mike standing registration differs');
  const intent = await verifyMikeStandingIntent({...options, intent: registration});
  return Object.freeze({...intent, lease: registration.lease});
}
