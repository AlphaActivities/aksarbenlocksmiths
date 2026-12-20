import test from 'node:test';
import assert from 'node:assert/strict';
import {generateKeyPairSync,sign} from 'node:crypto';
import {inspectFreshMikeBaseline} from './mike-fresh-baseline-intake.review.mjs';
import {makeFreshBaselineReview} from './mike-fresh-baseline-compose.review.mjs';
import {makeFreshBaselineReadback} from './mike-fresh-baseline-readback.review.mjs';
const identity = {commit:'5881856e33b53e849c36d0ba1b9c598ed49f4388',version:'299e989c-7101-4cc1-821a-489c1d0f9954',scope:'mike-private-staging',syntheticFixture:true};
import {deflateSync} from 'node:zlib';
import {createHash} from 'node:crypto';
function chunk(type,payload){
 const length=Buffer.alloc(4),crc=Buffer.alloc(4),body=Buffer.concat([Buffer.from(type),payload]);
 length.writeUInt32BE(payload.length);
 let c=0xffffffff;
 for(const value of body){c^=value;for(let j=0;j<8;j++)c=(c>>>1)^((c&1)?0xedb88320:0);}
 crc.writeUInt32BE((c^0xffffffff)>>>0);
 return Buffer.concat([length,body,crc]);
}
function png(width){
 const h=Buffer.alloc(13);h.writeUInt32BE(width);h.writeUInt32BE(2,4);h[8]=8;h[9]=2;
 return Buffer.concat([Buffer.from([137,80,78,71,13,10,26,10]),chunk('IHDR',h),chunk('IDAT',deflateSync(Buffer.alloc(2*(width*3+1)))),chunk('IEND',Buffer.alloc(0))]);
}

const manifest='82c04237483c2e89478310e3517e2cfc4ab3d7c7e4bf38b46b5d1c802251c43c';
async function setup({revoked=false,changed=false,tampered=false}={}){
 const {publicKey,privateKey}=generateKeyPairSync('ed25519');
 const now=1700000000000;
 const readCapture=makeFreshBaselineReadback({namespace:'fresh-baseline-review/8019/'+manifest,readPrivateObject:async key=>{
 const bytes=png(Number(key.split('/').pop().split('.')[0]));
 return {key,private:true,bytes,sha256:tampered?'0'.repeat(64):createHash('sha256').update(bytes).digest('hex')};
 }});
 const inspection=await inspectFreshMikeBaseline({readCapture:async width=>({bytes:png(width)}),readPreviewIdentity:async()=>identity});
 const a={kind:'mike-fresh-baseline-review-v1',assignmentId:'8019',manifest,instance:'alpha-v2-8019-'+manifest,scope:identity.scope,productionAllowed:false,additionalSpendCents:0,attestationId:'a'.repeat(64),fixtureId:'mike-synthetic-baseline-v1',baselineCommit:identity.commit,baselineVersion:identity.version,issuedAt:now,expiresAt:now+1000,captures:inspection.captures.map(c=>({...c,capturedAt:now-1}))};
 const payload=JSON.stringify(a),signature=sign(null,Buffer.from(payload),privateKey).toString('base64');
 let reads=0;
 return makeFreshBaselineReview({readCapture,readPreviewIdentity:async()=>++reads===3&&changed?{...identity,version:'changed'}:identity,readAttestation:async()=>({payload,signature}),trustedPublicKey:publicKey.export({type:'spki',format:'pem'}),readRevocations:async()=>revoked?[a.attestationId]:[],now:()=>now});
}
test('private readback and signed inspection remain review only',async()=>{const result=await (await setup())();assert.equal(result.attestation.signatureVerified,true);assert.equal(result.executionAuthorized,false);assert.equal(result.historicalProvenanceVerified,false);assert.equal(result.independentPolicyApprovalRequired,true);});
test('revocation stops composition',async()=>assert.rejects(await setup({revoked:true}),/Revoked/));
test('identity drift stops composition',async()=>assert.rejects(await setup({changed:true}),/identity changed/));
test('tampered storage stops composition',async()=>assert.rejects(await setup({tampered:true}),/readback mismatch/));
