# Alpha V2 general preview implementation checkpoint

Snapshot date: 2026-12-07 UTC.

Current standalone work branch: dev/alpha-v2-general-preview-foundation
Parent engine QA branch: qa/alpha-v2-intake-911
Latest isolated general candidate test: GitHub Actions run 47747840182, success.

Implemented:
1. general-preview-candidate.mjs, validates owner-scoped client, repository, preview branch, file tree head, creation, modification and bounded file contents.
2. Separately signed general preview authorization contract with Ed25519 verification using the existing pinned permanent signer fingerprint and distinct domain. Mike's standing authorization cannot be replayed for another client.
3. Tests demonstrating creation of 40 files in one assignment and creation of multiple page components plus modification of existing files, as well as stale source and unauthorized file rejection.
4. Reference metadata pinned to current preview commits of Mike, Juan, Darcy and Missy. Read-only design pattern selection requires separately permitted reference repositories. Customer data, auth credentials and private assets are excluded.
5. A real synthetic future-client dashboard under fixtures/fifth-client-synthetic with interactive Overview, Leads and Schedule views, responsive CSS and fictional records. CI verifies local navigation, escaping, no network or live customer integrations.

Not yet implemented or authorized:
1. AI inference connected to this new general candidate contract.
2. A separately owner-signed grant for any fifth-client repository, staging branch or reference list.
3. A general staging publisher and browser acceptance for newly created files.
4. A protected fifth-client Cloudflare Worker and permanent durable receipt.
5. Unattended least-privilege registration of general assignments. Existing Mike registration still uses authorized management tools, not independent general registration.

Operational safeguards:
No production releases. No new paid resources. No live client data writes. The existing Mike standing grant and protected signer key are unchanged. General file creation is NOT enabled in the live private executor yet.

Continuation:
Finish and independently verify Mike's Batch 916 private animation correction, if not already verified. Add separate signed general-client authorization and trusted source existence checks before connecting this module to a new private worker and automation. Do not present synthetic CI as a deployed client application.
