import {execFileSync} from 'node:child_process';
import {readFile, writeFile} from 'node:fs/promises';
import {isDeepStrictEqual} from 'node:util';
import {prepareAssignmentDraft} from './assignment-intake-draft.mjs';

const repository = 'AlphaActivities/aksarbenlocksmiths';
const signerRepository = 'AlphaActivities/alpha-v2-independent-signer';
const permanentFingerprint = '5bfdd281d8f1eefb0431ac10db3c0a27ffaaa991bf20853a0e62ecae179865aa';

function validateDraft(draft) {
  if (draft?.status !== 'draft-only' || draft.authorizationRequired !== true) {
    throw Error('Expected an unauthorized assignment draft');
  }
  const validated = prepareAssignmentDraft(draft.manifest);
  if (!isDeepStrictEqual(draft, validated)) throw Error('Draft differs from intake format');
  return validated.manifest;
}

function protectedWorkflow(batchId, registration) {
  return `name: Protected signing for batch ${batchId}
on:
  workflow_dispatch:
permissions:
  contents: read
jobs:
  sign:
    if: github.ref == 'refs/heads/main'
    runs-on: ubuntu-latest
    timeout-minutes: 3
    environment: alpha-v2-signing
    steps:
      - uses: actions/checkout@11bd71901bbe5b1630ceea73d27597364c9af683
        with:
          persist-credentials: false
      - name: Verify protected registration and sign exact approval
        env:
          SIGNER_PRIVATE_KEY: ${'$'}{{ secrets.ALPHA_V2_SIGNING_PRIVATE_KEY }}
        run: |
          node --input-type=module <<'NODE'
          import assert from 'node:assert/strict';
          import {appendFileSync, readFileSync} from 'node:fs';
          import {createHash, createPrivateKey, createPublicKey} from 'node:crypto';
          import {signApprovalEntry} from './signer/approval-signing.mjs';
          import {createSignedApprovalLookup} from './signer/signed-approval-entry.mjs';

          const registration = JSON.parse(readFileSync('approvals/${batchId}.json', 'utf8'));
          assert.deepEqual(registration, ${JSON.stringify(registration)});
          const pem = process.env.SIGNER_PRIVATE_KEY;
          delete process.env.SIGNER_PRIVATE_KEY;
          const key = createPrivateKey(pem);
          const publicKey = createPublicKey(key);
          const fingerprint = createHash('sha256').update(publicKey.export({type:'spki',format:'der'})).digest('hex');
          assert.equal(fingerprint, '${permanentFingerprint}');
          const entry = signApprovalEntry(registration, key);
          const lookup = createSignedApprovalLookup({repository:registration.repository, publicKey, readEntry:async () => entry});
          assert.equal(await lookup(registration.batchId), registration.commit);
          appendFileSync(process.env.GITHUB_STEP_SUMMARY, JSON.stringify(entry) + '\\n');
          NODE
`;
}

function prepareSignerRequest(manifest, commit) {
  if (!/^[a-f0-9]{40}$/.test(commit ?? '')) throw Error('Expected full immutable Git commit SHA');
  const git = args => execFileSync('git', args, {encoding:'utf8', maxBuffer:8 * 1024 * 1024});
  if (git(['cat-file', '-t', commit]).trim() !== 'commit') throw Error('Expected a Git commit object');
  const {batchId} = manifest;
  const manifestPath = 'tools/development-engine-v2/requests/batch-' + batchId + '-approval.json';
  const committedManifest = JSON.parse(git(['show', commit + ':' + manifestPath]));
  if (!isDeepStrictEqual(committedManifest, manifest)) throw Error('Committed manifest does not match draft');
  const registration = {version:1, repository, batchId, commit};
  return {
    status:'signer-review-required',
    authorizationRequired:true,
    manifest:{repository, path:manifestPath, commit},
    signer:{repository:signerRepository, base:'main', environment:'alpha-v2-signing'},
    files:{
      ['approvals/' + batchId + '.json']:JSON.stringify(registration, null, 2) + '\n',
      ['.github/workflows/protected-batch-' + batchId + '-signing.yml']:protectedWorkflow(batchId, registration),
    },
  };
}

const [operation, input, output, commit, ...extra] = process.argv.slice(2);
if (!input || !output || extra.length ||
    (operation !== 'manifest' && operation !== 'signing-request') ||
    (operation === 'manifest' ? commit !== undefined : !commit)) {
  throw Error('Usage: node assignment-intake-handoff.mjs manifest draft.json manifest.json or signing-request draft.json request.json FULL_COMMIT_SHA');
}
const manifest = validateDraft(JSON.parse(await readFile(input, 'utf8')));
const result = operation === 'manifest' ? manifest : prepareSignerRequest(manifest, commit);
await writeFile(output, JSON.stringify(result, null, 2) + '\n', {flag:'wx', mode:0o600});
process.stdout.write(JSON.stringify({status:result.status ?? 'manifest-prepared', authorizationRequired:true, batchId:manifest.batchId}) + '\n');
