# Mike single-owner authorization transition (review-only)
Owner agreed to redesign the approval model on 2026-12-20 because there is no second human reviewer. This approval of the design is not approval of a migration, protected grant, or assignment execution.

## Roles and boundaries
- Owner account: AlphaActivities (GitHub account ID 208182325). Explicitly labelled owner authorization, never independent human review.
- Automated machine verification: exact trusted CI workflow ID/event/run/commit checks; protected signer publishes signed immutable owner decision.
- Existing original registration, preserved 390 capture, historical evidence checks, signature fingerprint, revocation, capacity and receipt constraints remain intact.
- Exact fresh baseline 8019 fallback only, at existing unchanged private baseline, synthetic fixtures, zero spend, no production or customer data. No authorization for 8020 under this policy.

## Required owner decision
The protected signer must receive a manually entered, pinned exact reviewed engine commit and SHA256 of the reviewed migration bundle, and explicit fresh-baseline approval. Separate owner approval of the protected environment must be recorded by GitHub. Signer must check exact machine workflow runs and immutable request before constructing a signed artifact; the implementation agent must never generate or simulate the owner's protected approval. Owner approval in chat authorizes development only. If self-review prevention conflicts with the single-owner environment, explicitly redesign the approval configuration with the owner before activating it; do not bypass an existing environment gate. Signing key remains in the protected environment and never enters the engine or client.

## Implementation in this branch
The review verifier binds the signed decision to the exact owner, assignment, repository, migration digest, reviewed commit, original registration manifest, expiry, revocation list, protected environment approval receipt and nine exact workflow/event results. Its result explicitly marks independentHumanReview=false and executionAuthorized=false. Production trust configuration must be immutable deployment configuration and pin the existing trusted signer fingerprint; the test fingerprint is for synthetic fixtures only. Protected approval reader must authenticate exact dispatch inputs from trusted signer-controlled records and actual GitHub environment approval, not unverified caller fields. Run readers must authenticate GitHub responses and inspect the expected jobs as well as the overall result before reporting successful status. All ports remain unimplemented live.

## Next implementation stages
1. Add protected owner-decision workflow and signer publication proposal on a separate signer review branch. Bind exact input decision and GitHub environment approval to signed artifact; preserve existing execution grant workflow and key. Do not dispatch.
2. Implement authenticated provider readers from immutable signer revisions and current revocations; verify the exact CI run/commit/job suite, including this verifier's tests and the fresh bucket policy test. Confirm free capacity before dispatch. Test owner decision with synthetic keys, never the production key.
3. Add narrow private bucket metadata policy for existing dedicated storage identity, prove SELECT only on exact private bucket; prove wrong identities/other buckets/mutations denied. Review migrations and hash exact ordered bundle. Apply only after owner decision and authenticated readiness.
4. Integrate distinct fresh evidence route after signed owner decision and capture attestation; historical path remains unchanged and historical provenance remains unverified. No fallback to caller booleans. Preserve original registration and PNG; capture new evidence in separate namespace.
5. Run private dormant deployment, check bindings, version, and disabled switches, then request separate protected execution grant. Verify capacity before launch. 8020 stays behind verified 8019 receipt and physical iPhone test.

No live configuration, signer grant, migration, provider launch, production release, or paid resource is authorized by this branch.
