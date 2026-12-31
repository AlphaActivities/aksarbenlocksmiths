import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,writeFile,rm,chmod,symlink,link} from 'node:fs/promises';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {readPhaseFilesReview} from './read-phase-files.review.mjs';
// These cases must reject before decode, so no valid or private PNG needed.
async function withDir(fn){const dir=await mkdtemp(join(tmpdir(),'alpha-review-files-'));await chmod(dir,0o700);try{for(const w of [390,820,1440])await writeFile(join(dir,w+'.png'),Buffer.alloc(100),{mode:0o600});await fn(dir)}finally{await rm(dir,{recursive:true,force:true})}}
const read=(directory,opts={})=>readPhaseFilesReview({mode:'disposable-quarantine-review-only',phase:'before',directory,maxBytesEach:700000,verifyQuarantine:async()=>true,...opts});
test('no file read without trusted quarantine identity approval',async()=>withDir(async d=>assert.rejects(read(d,{verifyQuarantine:async()=>false}))));
test('extra output or missing output denied',async()=>withDir(async d=>{await writeFile(join(d,'extra'),Buffer.alloc(1),{mode:0o600});await assert.rejects(read(d));await rm(join(d,'extra'));await rm(join(d,'820.png'));await assert.rejects(read(d))}));
test('symlink denied without following target',async()=>withDir(async d=>{await rm(join(d,'390.png'));await symlink('820.png',join(d,'390.png'));await assert.rejects(read(d))}));
test('hardlinked file denied before decode',async()=>withDir(async d=>{await rm(join(d,'390.png'));await link(join(d,'820.png'),join(d,'390.png'));await assert.rejects(read(d))}));
test('wrong file mode or oversized file denied',async()=>withDir(async d=>{await chmod(join(d,'390.png'),0o644);await assert.rejects(read(d));await chmod(join(d,'390.png'),0o600);await assert.rejects(read(d,{maxBytesEach:57}))}));
test('review mode cannot become live; directory permissions fail closed',async()=>withDir(async d=>{await assert.rejects(read(d,{mode:'live'}));await chmod(d,0o755);await assert.rejects(read(d))}));
