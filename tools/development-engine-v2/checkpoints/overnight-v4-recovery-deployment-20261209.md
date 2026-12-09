# Overnight v4 recovery deployment, December 9 UTC

Deployed the exact independently compiled artifact alpha-v2-v4-private-review-only from GitHub Actions run 48233888409, 219 passing tests, artifact ID 16252455012. Verified archive SHA-256 3d6d6c3037520e63b17deca7387da144dd924b550afcf7f2f494204b0003e7e7 and module SHA-256 8b2e6c84b5e724d763b62ecb2447b8e0d4175f7561b3239cde70c64942afef69. No rebuild. Source 39c83f65a5df2cdfa4de090601675d2183b59bc6.

Private trusted runner deployment 7213b952-672d-4003-b566-17ceaadd0593 serves Worker 0cc4d002-f94a-407a-91d4-5c68b514e3d3. All 17 bindings were strictly inherited, all five named handlers preserved, and the two public URL settings remain disabled. Both overnight v4 gates remain 0.

Independently verified the protected signature at signer commit 824eb4e4f825004f22acc75164675ba0f85d39d9, empty revocations, exact assignment and active window. The v4 registration remains revision 0 with no lease and no permanent receipt. The owner status query returned 1 queued, 0 running and 0 verified. Mike staging remains at commit 94ec26a7f0536afd42c9a94df73162225de783b5 and Worker 85c2897e-33e2-40ca-900c-b820b4cdaa9c.

## Stop condition

The private browser limit probe rejected the free-capacity assumption. A read-only diagnostic completed in alpha-v2-0800-v4-browser-capacity-check-2 on workflow alpha-v2-v4-capacity-readback. The binding reported 1 available acquisition, 0 active sessions, 0 ms delay and a maximum of 4 concurrent sessions. Cloudflare's published Free plan limit is 3 concurrent sessions, so this does not establish the account's current plan or zero additional cost. The account subscriptions endpoint returned 403 because the existing connection lacks billing read. The dashboard required sign-in. No cloud browser session was opened.

Leave both switches off pending authoritative plan and included Browser Run capacity verification. The actual recovery instance alpha-v2-overnight-0800-v4-recovery-1 was never created. Keep the original ID reserved. Once the free allowance is confirmed and the grant is still in its active window, recheck the unchanged deployment, registration and single allowed ID, then dispatch with an object containing assignmentId 8018 using the Workflow binding. Stop on any execution failure. Public and preview URLs stay disabled. Production and customer data were untouched.

The signed window ends 2026-12-09T18:00:00Z. No additional signature is needed during the valid window.
