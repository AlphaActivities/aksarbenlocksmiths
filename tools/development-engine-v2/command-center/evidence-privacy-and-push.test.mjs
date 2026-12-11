import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const source=n=>readFileSync(new URL('./'+n,import.meta.url),'utf8');
const app=source('app.mjs'),html=source('index.html'),auth=source('auth.mjs'),css=source('styles.css'),sql=source('push-owner-observation.review.sql'),sw=source('sw.js');
const evidence=JSON.parse(source('evidence-8018-synthetic.review.json'));
const proposal=JSON.parse(source('assignment-8019-proposal.review.json'));
test('Only truthful recovered synthetic screenshot previews, no binary in public repo',()=>{
 assert.equal(evidence.kind,'SYNTHETIC_REHEARSAL_ONLY');
 assert.equal(evidence.productionAllowed,false);
 assert.deepEqual(evidence.previews.map(p=>p.viewport),[390,820,1440]);
 assert(evidence.previews.every(x=>/^[a-f0-9]{64}$/.test(x.originalPngSha256)));
 assert(evidence.previews.every(x=>/^\/evidence\/8018-(390|820|1440)\.webp$/.test(x.route)));
 assert.match(app,/function syntheticEvidenceGallery\(batch,items\)/);
 assert.match(app,/synthetic browser acceptance captures/);
 assert.match(app,/not final private staging screenshots or before and after comparisons/);
 assert.match(app,/cb4e0ce46a172f9a25fe70db38aa697c0fc8416ec5ab62c4ccf3cacffae77247/);
 assert.match(css,/\.evidence-gallery/);
 assert.match(css,/\.evidence-shot/);
 assert.match(css,/\.evidence-action/);
});
test('Open engineering panels survive normal owner status refresh',()=>{
 assert.match(app,/const expanded=\[\.\.\.document\.querySelectorAll\('\.batch-card\[data-batch-id\]'\)\]/);
 assert.match(app,/section\.open=true/);
 assert.match(app,/shot\.open=previous\.shots\.includes\(i\)/);
 assert.match(app,/previouslyOpen\.has\(row\.dataset\.noticeId\)/);
});
test('Provider acceptance and owner observed on iPhone are separately recorded',()=>{
 assert.match(html,/id="confirm-push-observed"/);
 assert.match(html,/Only confirm after seeing the actual alert on your iPhone/);
 assert.match(app,/alpha_v2_command_center_push_status/);
 assert.match(app,/alpha_v2_command_center_confirm_push_observed/);
 assert.match(app,/owner_manual_observation/);
 assert.match(app,/provider>=test/);
 assert.match(sql,/last_owner_observed_at/);
 assert.match(sql,/d\.last_test_at >= now\(\)-interval '60 minutes'/);
 assert.match(sql,/d\.last_delivery_at >= d\.last_test_at/);
 assert.match(sql,/engine_v2\.command_center_owners/);
 assert.match(sql,/d\.owner_id=owner_uid AND d\.endpoint=p_endpoint/);
 assert.match(sql,/REVOKE ALL ON FUNCTION public\.alpha_v2_command_center_confirm_push_observed\(text\) FROM PUBLIC,anon/);
 assert.match(auth,/alpha_v2_command_center_confirm_push_observed/);
});
test('8019 only a proposed new protected assignment with no replay',()=>{
 assert.equal(proposal.assignmentId,'8019');
 assert.equal(proposal.launchAllowed,false);
 assert.equal(proposal.constraints.additionalSpendCents,0);
 assert.equal(proposal.constraints.legacyAuthorizationReusable,false);
 assert.equal(proposal.constraints.independentSignerRequired,true);
 assert.equal(proposal.constraints.productionDeployment,false);
 assert.equal(proposal.signature,null);
 assert.equal(proposal.grantId,null);
});
test('Worker image handler patch is narrowly scoped to private synthetic image routes',()=>{
 const patch=JSON.parse(source('private-gallery-worker-patch.review.json'));
 assert.deepEqual(patch.allowedPaths,evidence.previews.map(p=>p.route));
 assert(patch.allowedPaths.every(path=>patch.bodyTo.includes(path)));
 assert.match(patch.typeTo,/image\/webp/);
 assert.match(patch.bodyTo,/Uint8Array\.from\(atob\(ASSETS\[p\]\)/);
 assert.match(patch.bodyTo,/Cache-Control/);
 assert.equal(patch.productionAllowed,false);
 assert.equal(patch.githubContainsImageBytes,false);
 assert(evidence.previews.every(x=>/^[a-f0-9]{64}$/.test(x.optimizedPreviewSha256)));
 assert.equal(evidence.previews.reduce((s,x)=>s+x.optimizedPreviewBytes,0),5130);
});
test('Evidence assets remain noncached private URLs',()=>{
 assert.match(sw,/static-v30/);
 assert.doesNotMatch(sw,/evidence\/8018-390/);
 assert.match(sw,/Never cache authenticated API responses/);
});
