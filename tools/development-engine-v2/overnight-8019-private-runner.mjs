import {capture8019PrivateEvidence} from './overnight-8019-capture-orchestration.mjs';
import {make8019PrivateBrowserCapture} from './overnight-8019-private-browser.mjs';
import {make8019PrivateRetention} from './overnight-8019-private-retention.mjs';

// Bind this entry point in the private workflow, with the independent grant
// verifier and version-pinned staging asset reader supplied by that workflow.
export function make8019PrivateEvidenceRunner({authorize, browser, readDeployment, bucket}) {
  if (typeof authorize !== 'function' || typeof readDeployment !== 'function' ||
      typeof browser?.newContext !== 'function') {
    throw Error('Private evidence runner dependencies unavailable');
  }
  const capture = make8019PrivateBrowserCapture({browser, readDeployment});
  const retain = make8019PrivateRetention(bucket);
  return request => capture8019PrivateEvidence(request, {authorize, capture, retain});
}
