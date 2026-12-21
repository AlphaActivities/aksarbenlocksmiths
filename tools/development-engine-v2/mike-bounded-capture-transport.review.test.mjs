import test from 'node:test';
import assert from 'node:assert/strict';
import {readBoundedCapture} from './mike-bounded-capture-transport.review.mjs';
test('valid capture',async()=>assert.deepEqual(await readBoundedCapture(new Response(Buffer.alloc(32,7)),32),Buffer.alloc(32,7)));
test('declared oversize',async()=>assert.rejects(readBoundedCapture(new Response(Buffer.alloc(32),{headers:{'content-length':'33'}}),32),/Invalid capture length/));
test('stream oversize',async()=>assert.rejects(readBoundedCapture(new Response(Buffer.alloc(33)),32),/Capture exceeds limit/));
test('short capture',async()=>assert.rejects(readBoundedCapture(new Response(Buffer.alloc(23)),32),/Capture too short/));
test('failed HTTP',async()=>assert.rejects(readBoundedCapture(new Response('denied',{status:403})),/Invalid capture response/));
test('invalid limit',async()=>assert.rejects(readBoundedCapture(new Response(Buffer.alloc(32)),16000001),/Invalid capture limit/));
test('redirect rejected',async()=>assert.rejects(readBoundedCapture({status:200,redirected:true,body:{}},32),/Invalid capture response/));

 test('rejects partial HTTP response',async()=>{await assert.rejects(readBoundedCapture(new Response(new Uint8Array(32),{status:206})),/Invalid capture response/);});
 test('rejects mismatched declared length',async()=>{await assert.rejects(readBoundedCapture(new Response(new Uint8Array(32),{headers:{'content-length':'33'}})),/Capture length mismatch/);});
