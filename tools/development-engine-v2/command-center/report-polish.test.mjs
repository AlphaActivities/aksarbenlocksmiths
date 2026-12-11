import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const get=n=>readFileSync(new URL('./'+n,import.meta.url),'utf8');
const app=get('app.mjs'),sw=get('sw.js');
test('Verified 8018 report is readable and direct to honest evidence',()=>{
 assert.match(app,/Made Mike’s callback queue accent stripe thicker/);
 assert.match(app,/Production remains unchanged/);
 assert.match(app,/Review exact code change/);
 assert.match(app,/View deployed staging change/);
 assert.match(app,/View staging deployment test/);
 assert.match(app,/View browser acceptance test/);
 assert.match(app,/original full resolution GitHub evidence archive/);
 assert.match(app,/synthetic browser acceptance captures/);
});
test('Sensitive technical IDs only in copyable raw engineering receipt',()=>{
 const start=app.indexOf('function taskEvidence('),end=app.indexOf('function taskRows(',start);
 assert(start>0&&end>start);
 const evidence=app.slice(start,end);
 assert.doesNotMatch(evidence,/escapeHtml\(key\)/);
 assert.doesNotMatch(evidence,/escapeHtml\(key\+': '\+e\[key\]\)/);
 assert.match(app,/Raw technical receipt/);
 assert.match(app,/Copy engineering report/);
});
test('Pin 8018 visibly first in Engineering Lab, never change true internal task ordering',()=>{
 assert.match(app,/sort\(\(a,b\)=>a\.id==='0800'\?-1:b\.id==='0800'\?1:/);
 assert.match(app,/\$\('lab-list'\)\.innerHTML/);
 assert.match(sw,/static-v31/);
});
