// Actual synthetic Chromium PNG validation after both containers closed.
// No customer data, provider evidence, or signed live closure implied.
import assert from 'node:assert/strict';
import {resolve,join} from 'node:path';
import {lstat} from 'node:fs/promises';
import {readPhaseFilesReview} from './quarantine/read-phase-files.review.mjs';
assert.equal(process.argv.length,3);
assert.equal(process.env.MIKE_DISPOSABLE_CHROMIUM,'yes');
const root=resolve(process.argv[2]),info=await lstat(root);
assert.ok(info.isDirectory()&&!info.isSymbolicLink()&&(info.mode&0o777)===0o700&&info.uid===process.getuid());
const rows={};
for(const phase of ['before','after']){
 const directory=join(root,phase),st=await lstat(directory);
 rows[phase]=await readPhaseFilesReview({mode:'disposable-quarantine-review-only',phase,directory,maxBytesEach:700000,verifyQuarantine:async x=>x.directory===directory&&x.phase===phase&&x.device===String(st.dev)&&x.inode===String(st.ino)});
}
assert.equal(rows.before.length+rows.after.length,6);
for(let i=0;i<3;i++){
 assert.equal(rows.before[i].width,rows.after[i].width);
 assert.notEqual(rows.before[i].sha256,rows.after[i].sha256);
 assert.notEqual(rows.before[i].pixelDigest,rows.after[i].pixelDigest);
}
const total=[...rows.before,...rows.after].reduce((n,x)=>n+x.bytes.length,0);
assert.ok(total<=4200000);
console.log('PASS: six actual synthetic Chromium PNGs from two closed containers; three independently decoded differing pixel pairs; bytes='+total);

