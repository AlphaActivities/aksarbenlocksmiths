import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {validateIntake} from './dynamic-intake.mjs';
import {approvedPatchForTask,assertApprovedPatchCandidate} from './approved-patch.mjs';
import {checkDevelopmentAssignment} from './standing-development-policy.mjs';
const manifest=JSON.parse(readFileSync(new URL('./requests/batch002-reviewed-luxury-executable.json',import.meta.url),'utf8'));
const grant=JSON.parse(readFileSync(new URL('./requests/batch002-reviewed-v2-grant.json',import.meta.url),'utf8'));
test('reviewed exact luxury assignment complies with the independent bounded v2 grant',()=>{
 assert.equal(validateIntake(manifest,manifest),true);
 assert.equal(checkDevelopmentAssignment(grant,manifest,new Date('2026-12-08T01:30:00Z')),true);
 const plan=approvedPatchForTask(manifest,1);
 assert.deepEqual(plan.edits.map(x=>x.path),['src/admin/main.tsx','src/admin/admin.css']);
 assert.equal(plan.base,'d2486b2cd3b26e17419c1e59a21d6b9cbe0398b4');
 for(const e of plan.edits)assert(e.after.length<=4000);
});
test('reviewed private staging candidate preserves exact anchors and bytes',()=>{
 const plan=approvedPatchForTask(manifest,1);
 const files=Object.fromEntries(plan.edits.map(e=>[e.path,'BEFORE\n'+e.before+'\nAFTER']));
 const candidate=Object.fromEntries(plan.edits.map(e=>[e.path,files[e.path].replace(e.before,e.after)]));
 assert.equal(assertApprovedPatchCandidate({approved:manifest,position:1,base:plan.base,files,candidate}),true);
 assert.throws(()=>assertApprovedPatchCandidate({approved:manifest,position:1,base:plan.base,files,candidate:{...candidate,'netlify/functions/crm.mjs':'no'}}));
});
