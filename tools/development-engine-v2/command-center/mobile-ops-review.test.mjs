import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const file=n=>readFileSync(new URL('./'+n,import.meta.url),'utf8');
const app=file('app.mjs'),auth=file('auth.mjs'),html=file('index.html'),css=file('styles.css'),sql=file('approval-review-only.review.sql'),sw=file('sw.js');
test('mobile report provides verified tasks and evidence without fabricated visual images',()=>{
 assert.match(app,/function reportSections\(batch,details\)/);
 assert.match(app,/const reportDate=value=>/);
 assert.match(app,/Visual evidence gallery/);
 assert.match(app,/synthetic browser acceptance captures/);
 assert.match(app,/Raw technical receipt/);
 assert.match(app,/function copyReportButton/);
 assert.match(css,/\.engineering-report/);
 assert.match(css,/\.report-technical/);
});
test('mobile draft optional HTTPS reference retains private draft only',()=>{
 assert.match(html,/id="draft-evidence-link" type="url"/);
 assert.match(app,/parsed\.protocol!=='https:'/);
 assert.match(app,/instructions\.length\+suffix\.length>4000/);
 assert.match(app,/Screenshot reference:/);
 assert.match(html,/Screenshots are not uploaded or publicly shared/);
 assert.match(html,/Save private assignment draft/);
});
test('owner approval reviews are inert and require explicit independent signing',()=>{
 assert.match(html,/Review and approval preparation/);
 assert.match(html,/No execution authority/);
 assert.match(app,/function renderApprovalReviews/);
 assert.match(app,/recordOwnerApprovalReview/);
 assert.match(auth,/alpha_v2_command_center_record_approval_review/);
 assert.match(sql,/CREATE TABLE IF NOT EXISTS engine_v2\.command_center_approval_reviews/);
 assert.match(sql,/auth\.uid\(\)/);
 assert.match(sql,/d\.owner_id=current_owner AND d\.status='draft'/);
 assert.match(sql,/'executionAuthorized',false/);
 assert.match(sql,/'released',false/);
 assert.match(sql,/ENABLE ROW LEVEL SECURITY/);
 assert.match(sql,/AFTER INSERT ON engine_v2\.command_center_assignment_drafts/);
 assert.match(sql,/Assignment approval required/);
 assert.match(sql,/ON CONFLICT\(owner_id,event_key\) DO NOTHING/);
 assert.match(sql,/REVOKE ALL ON FUNCTION engine_v2\.command_center_draft_review_notice\(\)/);
 assert.match(sql,/REVOKE ALL ON engine_v2\.command_center_approval_reviews FROM PUBLIC,anon,authenticated/);
 assert.doesNotMatch(sql,/UPDATE\s+engine_v2\.dynamic_tasks|GRANT EXECUTE ON FUNCTION engine_v2\.|INSERT INTO engine_v2\.approval_registry|sendNotification|http_post/i);
});
test('manual owner push test requires a registered device and explicit click',()=>{
 assert.match(html,/id="test-notifications"[^>]*disabled/);
 assert.match(app,/\$\('test-notifications'\)\.disabled=!registered/);
 assert.match(app,/await sendDeviceTest\(\)/);
 assert.match(app,/if\(button\.disabled\|\|!ownerAllowed\|\|!authState\(\)\.signedIn\)return/);
 assert.match(html,/Provider acceptance is not proof/);
});
test('mobile PWA shell refreshes to latest reviewed assets',()=>{
 assert.match(sw,/static-v31/);
 assert.match(sw,/Never cache authenticated API responses/);
 assert.match(css,/\.approval-choices/);
});
