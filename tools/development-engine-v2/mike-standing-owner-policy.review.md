# Standing owner policy v2 review

Distinct review-only verifier and GitHub reader for the non-expiring Mike 8019 owner decision. No v1 fallback, no execution grant, no runtime wiring. A new trusted workflow ID must be provisioned after the source workflow is independently reviewed and merged. Use the pinned migration commit and digest, not this verifier commit. The authenticated current signer head and revocation ledger are mandatory; an unavailable, malformed, revoked, tampered or changed policy fails closed. The result has executionAuthorized=false even years after issuance. Execution grant verification, capacity, storage, and historical evidence gates are unchanged. No production, customer data, or additional spend.

V1 remains archival and retains its original signed expiry. V2 requires a fresh owner-approved signature and independent publication on signer main. It is not yet active.
