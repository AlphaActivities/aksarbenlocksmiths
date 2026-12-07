import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const main=readFileSync(new URL('../../src/admin/main.tsx',import.meta.url),'utf8');
const css=readFileSync(new URL('../../src/admin/admin.css',import.meta.url),'utf8');
const preflight=JSON.parse(readFileSync(new URL('./requests/batch002-luxury-navigation-preflight.json',import.meta.url),'utf8'));
test('real admin mobile menu retains accessible dialog and focus restoration',()=>{
 assert.match(main,/id="c1-mobile-menu"/);
 assert.match(main,/aria-controls="c1-mobile-menu" aria-expanded=\{menuOpen\}/);
 assert.match(main,/onClose=\{\(\) => \{/);
 assert.match(main,/opener\.current\?\.focus\(\)/);
 assert.match(main,/menu\.current\?\.showModal\(\)/);
});
test('both accessible menu controls expose luxury icons and proper labels',()=>{
 assert.match(main,/className="c1-menu-button c1-menu-trigger"/);
 assert.match(main,/className="c1-menu-button c1-menu-close-button"/);
 assert.match(main,/aria-label="Open navigation"/);
 assert.match(main,/aria-label="Close navigation"/);
 assert.equal((main.match(/className="c1-menu-glyph"/g)||[]).length,2);
});
test('button has a gold light sweep and reduced motion support',()=>{
 assert.match(css,/@keyframes c1-luxury-menu-sweep/);
 assert.match(css,/\.c1-mobile-menu\[open\] \.c1-menu-close-button::before/);
 assert.match(css,/prefers-reduced-motion: reduce/);
 assert.match(css,/c1-luxury-menu-sweep[^\n]*\{/);
});
test('drawer remains constrained and header adapts to iPhone screens',()=>{
 assert.match(css,/width: min\(256px, calc\(100vw - 48px\)\)/);
 assert.match(css,/@media \(max-width: 480px\)/);
 assert.match(css,/\.c1-shell \.c1-mobile-panel nav a\[aria-current="page"\]/);
});
test('replacement Batch 002 has ten distinct ordered tasks and no signed claims',()=>{
 assert.equal(preflight.batchId,'002');
 assert.equal(preflight.client,'mike');
 assert.equal(preflight.tasks.length,10);
 assert.equal(preflight.policy.productionAllowed,false);
 assert.equal(preflight.policy.additionalSpend,0);
 assert.equal(preflight.policy.noLiveCustomerDataWrites,true);
 for(let i=0;i<10;i++){
  const t=preflight.tasks[i];
  assert.equal(t.position,i+1);
  assert.equal(t.assignmentId,String(i+11).padStart(3,'0'));
  assert.deepEqual(t.dependsOn,i?[i]:[]);
  assert.equal(t.execution,null);
  assert.equal(t.independentApproval,'pending');
 }
});
