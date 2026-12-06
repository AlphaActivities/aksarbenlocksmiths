import test from 'node:test';
import assert from 'node:assert/strict';
import {checkExistingPalette,canonicalColor} from './palette-equivalence.mjs';
test('existing white #fff is exactly equivalent to #ffffff',()=>{
 assert.equal(canonicalColor('#ffffff'),'#fff');
 assert.equal(canonicalColor('#AABBCC'),'#abc');
 assert.equal(checkExistingPalette('.original{color:#fff}', '.original{color:#ffffff}'),true);
});
test('specific signed red and navy colors allowed only in Mike entrance scope',()=>{
 assert.equal(checkExistingPalette('.original{color:#fff}', '.x{color:#ffffff;background:#a92f30;border-color:#17233a}', ['#a92f30','#17233a']),true);
 assert.throws(()=>checkExistingPalette('.original{color:#fff}', '.x{background:#a92f30}'),/New palette value/);
});
test('new colors and non-equivalent white aliases stay prohibited',()=>{
 assert.throws(()=>checkExistingPalette('.x{color:#fff}', '.x{color:#fffeff}', ['#a92f30','#17233a']),/New palette value/);
 assert.throws(()=>checkExistingPalette('.x{color:#fff}', '.x{color:#000000}', ['#a92f30','#17233a']),/New palette value/);
});
