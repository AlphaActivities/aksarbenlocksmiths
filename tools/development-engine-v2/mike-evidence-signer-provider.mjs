import {verifyMikeStandingIntent, verifyMikeStandingPlan} from './mike-evidence-standing-plan.mjs';

const origin = 'https://raw.githubusercontent.com/AlphaActivities/alpha-v2-independent-signer';
const signerFingerprint = '5bfdd281d8f1eefb0431ac10db3c0a27ffaaa991bf20853a0e62ecae179865aa';
const hashPattern = /^[a-f0-9]{40}$/;

function decode(value, maxLength) {
  if (typeof value !== 'string' || value.length > maxLength || !/^[A-Za-z0-9+/]+={0,2}$/.test(value)) {
    throw Error('Invalid independent signer artifact encoding');
  }
  return Uint8Array.from(atob(value), char => char.charCodeAt(0));
}

function makeMikeSignerProof({signerCommit, readVerifiedPredecessor, fetcher = fetch}) {
  if (!hashPattern.test(signerCommit ?? '')) {
    throw Error('Private registered signer configuration unavailable');
  }
  async function read(path) {
    const result = await fetcher(origin + path, {
      redirect: 'manual', cache: 'no-store', signal: AbortSignal.timeout(8000)
    });
    if (result.status !== 200) throw Error('Independent signer response unavailable');
    const body = await result.text();
    if (body.length > 50000) throw Error('Independent signer response oversized');
    return JSON.parse(body);
  }
  return async function loadProof() {
    const artifact = await read('/' + signerCommit + '/policies/mike-staging-evidence-v1.signed.json');
    const spki = decode(artifact.publicKeySpki, 256);
    const fingerprint = Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', spki)),
      value => value.toString(16).padStart(2, '0')).join('');
    if (fingerprint !== signerFingerprint) throw Error('Independent Mike signer key mismatch');
    const publicKey = await crypto.subtle.importKey('spki', spki, 'Ed25519', false, ['verify']);
    return {
      manifestBytes: decode(artifact.manifest, 44000), signature: decode(artifact.signature, 88),
      publicKey, signerCommit, readVerifiedPredecessor,
      readRevocations: async () => {
        const ledger = await read('/main/policies/revocations.json');
        if (ledger.version !== 1) throw Error('Independent revocation ledger version invalid');
        return ledger.revokedIds;
      }
    };
  };
}

export function makeMikeSignedIntentLoader(options) {
  const readProof = makeMikeSignerProof(options);
  return async ({assignmentId, manifestDigest}) => verifyMikeStandingIntent({
    ...await readProof(), intent: {assignmentId, manifestDigest, signerCommit: options.signerCommit}
  });
}

export function makeMikeSignedPlanLoader({registerSql, ...options}) {
  if (typeof registerSql !== 'function') throw Error('Private registered signer configuration unavailable');
  const readProof = makeMikeSignerProof(options);
  return async ({assignmentId, manifestDigest, lease}) => {
    const rows = await registerSql`select engine_v2.command_center_read_mike_evidence_registration(
      ${assignmentId}, ${manifestDigest}, ${lease}::uuid
    ) as registration`;
    const registration = rows[0]?.registration;
    if (registration?.assignmentId !== assignmentId || registration.manifestDigest !== manifestDigest ||
        registration.lease !== lease || registration.signerCommit !== options.signerCommit) {
      throw Error('Private Mike registration was not verified');
    }
    return verifyMikeStandingPlan({...await readProof(), registration});
  };
}
