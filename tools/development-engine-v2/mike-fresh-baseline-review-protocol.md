# Mike 8019 fresh baseline recovery protocol

Review proposal only. No execution authorization or runtime integration.

Preserve the original registration, manifest, instance and retained object unchanged. The retained object has present-day integrity only; do not assert historical authentication.

A separate fresh-baseline pathway must require an independently approved policy and a trusted attestation bound to assignment 8019, original manifest and instance, exact original private preview version and commit, deterministic synthetic fixture identity, capture timestamps, and three viewport dimensions (390, 820, 1440). Record byte and decoded pixel SHA-256 digests for each image. Verify preview identity before and after capture. Reject missing, duplicate or unexpected viewports, mismatched identities, expired or revoked authorization, untrusted signatures and mutable evidence references. The trust root must be independently configured, not supplied by the caller.

Store evidence privately using create-only semantics and verify readback. Label every fresh image as a reconstruction, never an original historical capture. Keep the existing historical evidence gate unchanged. Require independent review of the proposed policy, implementation and database migration before enabling any live recovery. Use the existing registration and recovery exclusion lock; do not launch another original execution. Keep 8020 blocked until 8019 has an independently verified durable receipt.

Acceptance tests: missing approval; forged signature; wrong assignment, manifest, instance, preview version or fixture; expired or revoked grant; missing or duplicate viewport; altered bytes or pixels; changed preview identity; attempted overwrite; concurrent recovery; historical gate regression. All must fail closed. No production changes, paid resources or live capture under this proposal.
