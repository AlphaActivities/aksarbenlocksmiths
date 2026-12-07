# Alpha V2 general development roadmap

Owner direction: support complete page and application creation, not merely fixed-anchor edits. Existing client implementations may serve as architectural and visual references.

## Sequence
1. Finish Batch 915 with independent animation acceptance and private staging evidence. Preserve existing standing grant and signing key.
2. Complete unattended least-privilege registration without exposing privileged credentials.
3. Design a separate general-development assignment contract supporting discovery, file creation, modification, and bounded deletion proposals. Do not widen the existing Mike grant.
4. Generate a candidate in an isolated branch/workspace; record all changed paths, base commit, diff, test results and artifact digest. Reject secrets, unauthorized repositories, production targets, and unapproved destructive operations.
5. Independently validate builds, tests, authenticated browser behavior, responsive layouts and accessibility before private preview publication.
6. Test a synthetic new page with multiple newly created files, then a synthetic multi-page application in an isolated repository/preview.
7. Design reusable reference inspection for the four existing clients. Reuse architecture and design patterns only; exclude customer records, credentials, private configuration and client-specific assets unless authorized.
8. Onboard fifth client after requirements, repository, preview target and authorization are established. Use synthetic data and separate environment credentials.

## Boundaries
No production changes or additional spending. Existing protected signing environment and key remain unchanged. Broader authorization requires explicit scoped approval before activation. No live customer data writes. Fail closed on missing independent evidence.

## Acceptance
Demonstrate one-line, single-file, multi-file, new-file and multi-page assignments. Verify scope enforcement, failed-test blocking, private preview deployment and durable receipts. Distinguish planned, implemented, tested and deployed capabilities.
