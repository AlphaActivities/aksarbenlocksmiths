# Recovery concurrency acceptance gates

Run only against disposable PostgreSQL fixtures, never live assignment rows. Use two independent connections and the reviewed schema and claim query.

1. Seed one original execution and no completion. Hold connection A after INSERT RETURNING, before COMMIT. Start B with the same original identity and a different replacement identity. Commit A. B must return zero rows or SQLSTATE 40001. Assert exactly one claim exists. Neither connection may launch before commit acknowledgment.
2. Repeat with A rolling back. B may acquire the claim or receive a serialization error; reconcile before retry. Assert at most one committed claim.
3. Seed a completion before claim acquisition. Assert zero claims and no provider call.
4. Race completion against claim acquisition. Both registrar and finisher must acquire the same original execution row lock and enforce mutually exclusive state transitions. A claim alone is insufficient to prevent a later completion; require this shared protocol before deployment.
5. Simulate lost commit acknowledgment. Read the claim by original identity; do not generate another replacement identity. Verify grant and evidence digests before reconciliation.
6. Simulate provider timeout after launch. Query deterministic replacement instance identity; never launch an alternative identity on ambiguity.
7. Reject expired, revoked, mismatched or unverified recovery grants before claim and again before provider launch. Retain original execution and screenshot unchanged.

Acceptance requires actual concurrent PostgreSQL runs, recorded results, and independent review. This document is a test specification, not evidence of passing tests. No live migration or provider execution is authorized by this file.
