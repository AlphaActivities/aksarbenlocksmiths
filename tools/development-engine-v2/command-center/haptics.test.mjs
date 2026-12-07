import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {hapticPreference,setHapticPreference,wireTactileFeedback} from './haptics.mjs';
const js=readFileSync(new URL('./haptics.mjs',import.meta.url),'utf8');
const html=readFileSync(new URL('./index.html',import.meta.url),'utf8');
test('tactile preference is opt-out, persisted and reversible',()=>{
 const values=new Map();
 globalThis.localStorage={getItem:key=>values.get(key)??null,setItem:(key,value)=>values.set(key,value)};
 globalThis.document={querySelectorAll:()=>[]};
 assert.equal(hapticPreference(),true);
 setHapticPreference(false);assert.equal(hapticPreference(),false);
 setHapticPreference(true);assert.equal(hapticPreference(),true);
 delete globalThis.localStorage;delete globalThis.document;
});
test('missing browser APIs fail safely and no haptic is falsely guaranteed',()=>{
 assert.doesNotThrow(()=>wireTactileFeedback());
 assert.match(js,/typeof vibrate==='function'/);
 assert.match(js,/iPhone\|iPad\|iPod/);
 assert.match(js,/setAttribute\('switch',''\)/);
 assert.match(js,/\.tabs button\[data-tab\]/);
 assert(!js.includes("'login-submit'"));
 assert(!js.includes("'draft-submit'"));
 assert(html.includes('id="tactile-enabled"'));
});
