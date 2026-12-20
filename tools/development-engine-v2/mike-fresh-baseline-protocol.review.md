# Mike 8019 fresh baseline recovery (proposal only)

This protocol does not authorize capture, execution, deployment, migration or receipt creation. Existing historical evidence gate remains unchanged.

## Preconditions
- Independent reviewer explicitly accepts fresh baseline provenance instead of historical capture proof.
- Verify original registration, manifest digest, original baseline commit 5881856e33b53e849c36d0ba1b9c598ed49f4388 and private preview version 299e989c-7101-4cc1-821a-489c1d0f9954 against trusted provider records.
- Preserve original 390px object and registration. No replay or overwrite. Mike private staging only, synthetic fixtures, zero additional spend.

## Capture contract
Capture 390, 820 and 1440 pixel widths from the exact original private baseline. Verify deployment identity before and after capture. Fail closed on mismatch. Store in distinct create-only recovery namespace. Record assignment, original instance and manifest, baseline commit and version, actual capture timestamp, dimensions, SHA256 of bytes and decoded pixels. Independently retrieve and validate each stored object. Never describe fresh captures as historical originals.

## Review and integration
Independent signed acceptance must bind the complete manifest and scope, with expiration and revocation checks. Verify using trusted keys, not caller supplied keys. Do not change historical gate or register another original execution. Acquire approved recovery exclusion lock before any execution. Require reviewed database migration, disabled runner readiness and fresh protected standing grant before launch. 8020 remains blocked until verified 8019 completion.

## Required negative tests
Reject missing or duplicate widths, wrong version or commit, changed deployment, invalid PNG, changed bytes, mismatched pixels, caller supplied trust roots, expired or revoked signatures, namespace collisions, concurrent original execution, duplicate receipts and premature 8020. Verify no production access or spending. This document is not implementation or approval.
