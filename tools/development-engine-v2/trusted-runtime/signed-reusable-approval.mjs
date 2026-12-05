import {createSignedApprovalLookup} from './signed-approval-entry.mjs';
import {createReusableApprovalReader} from './reusable-approval-reader.mjs';

// Both browser acceptance and runtime must pin the same independently
// managed verification key. No candidate-controlled configuration.
export function createSignedReusableApprovalReader({readEntry,publicKey,repository,readFileAtCommit}) {
  return createReusableApprovalReader({
    readRegisteredCommit:createSignedApprovalLookup({readEntry,publicKey,repository}),
    readFileAtCommit
  });
}
