import test from 'node:test';
import assert from 'node:assert/strict';
import {verifyProtectedMikeGrant} from './mike-protected-signed-grant.review.mjs';

// Exact public signature fixture from the independent signer repository.
// Test it at the original issuance time only; it must fail at current time.
const published={
  "manifest": "eyJraW5kIjoiYWxwaGEtdjItbWlrZS1zdGFnaW5nLWV2aWRlbmNlLXYxIiwiY2xpZW50IjoibWlrZSIsInJlcG9zaXRvcnkiOiJBbHBoYUFjdGl2aXRpZXMvYWtzYXJiZW5sb2Nrc21pdGhzIiwiYnJhbmNoIjoicHJldmlldy9jbG91ZGZsYXJlIiwicHJvZHVjdGlvbkFsbG93ZWQiOmZhbHNlLCJjdXN0b21lckRhdGFBY2Nlc3MiOmZhbHNlLCJhZGRpdGlvbmFsU3BlbmRDZW50cyI6MCwicGxhbnMiOlt7ImFzc2lnbm1lbnRJZCI6IjgwMTkiLCJiZWZvcmUiOnsiY29tbWl0IjoiNTg4MTg1NmUzM2I1M2U4NDljMzZkMGJhMWI5YzU5OGVkNDlmNDM4OCIsInZlcnNpb24iOiIyOTllOTg5Yy03MTAxLTRjYzEtODIxYS00ODljMWQwZjk5NTQifSwiY2FuZGlkYXRlU2hhIjoiZDM5YTI0MDA5ZDQyMGYwMGUxZDliYzZiMDcxNWY0YTMyNmEzMjA2OSIsImJyb3dzZXJSdW5JZCI6NDg4MjQzMDIxOTB9LHsiYXNzaWdubWVudElkIjoiODAyMCIsImJlZm9yZSI6eyJjb21taXQiOiJkMzlhMjQwMDlkNDIwZjAwZTFkOWJjNmIwNzE1ZjRhMzI2YTMyMDY5IiwicHJlZGVjZXNzb3JBc3NpZ25tZW50SWQiOiI4MDE5In0sImNhbmRpZGF0ZVNoYSI6IjI0MTU2NGY5OTBjZmFmMjJlM2ZjNjE4ODMwODk1YWE3NjExNGRjNDYiLCJicm93c2VyUnVuSWQiOjQ4ODI0MzAyMTkwfV0sImdyYW50SWQiOiJiMGFiYmRkYS03MDExLTQyYzUtOTZhZi0wYzY5NTAwNGYzM2MiLCJ2YWxpZEZyb20iOjE3OTcwNjg3MzYxNTgsImV4cGlyZXNBdCI6MTc5NzE1NTEzNjE1OH0=",
  "signature": "f//0ce4gxgnSc2atj9PxR4xdTqqahchUMN9z9+PmAYOMLM7/9dsh6XUXRnjYrl6QloUtZLFm6Vg0ngp4p2sBBg==",
  "publicKeySpki": "MCowBQYDK2VwAyEAXVmmPdq2M4jvCSwxrlRSImH8oFbZKh8sgRoO7Fvp8XE="
};
const manifest=JSON.parse(Buffer.from(published.manifest,'base64').toString());
const ledger={version:1,revokedIds:[]};
const check=(art=published,rev=ledger,now=manifest.validFrom+1000)=>
  verifyProtectedMikeGrant(art,rev,now);
test('verify protected published signature at original issuance',async()=>{
  const grant=await check();
  assert.equal(grant.verified,true);
  assert.equal(grant.revoked,false);
  assert.equal(grant.additionalSpend,0);
  assert.equal(grant.production,false);
  assert.deepEqual(grant.assignmentIds,['8019','8020']);
  assert.equal(grant.expiresAt,manifest.expiresAt);
});
test('the historical published grant is expired now and cannot authorize work',async()=>{
  await assert.rejects(check(published,ledger,Date.now()),/Grant expired or invalid/);
});
test('reject wrong signer key even when artifact otherwise appears intact',async()=>{
  const key=Buffer.from(published.publicKeySpki,'base64');
  key[key.length-1]^=1;
  await assert.rejects(check({...published,publicKeySpki:key.toString('base64')}),/Signer identity mismatch/);
});
test('reject tampered signature and manifest even when spend stays zero',async()=>{
  const signature=Buffer.from(published.signature,'base64');
  signature[0]^=1;
  await assert.rejects(check({...published,signature:signature.toString('base64')}),/Invalid protected signature/);
  const modified={...manifest,additionalSpendCents:1};
  await assert.rejects(check({...published,manifest:Buffer.from(JSON.stringify(modified)).toString('base64')}),/Invalid protected signature/);
});
test('reject revoked grant, missing revocations and incompatible ledger',async()=>{
  await assert.rejects(check(published,{version:1,revokedIds:[manifest.grantId]}),/revoked or revocations unavailable/);
  await assert.rejects(check(published,null),/revoked or revocations unavailable/);
  await assert.rejects(check(published,{version:2,revokedIds:[]}),/revoked or revocations unavailable/);
});
test('reject grants not yet valid or at exact expiry',async()=>{
  await assert.rejects(check(published,ledger,manifest.validFrom-1),/Grant expired or invalid/);
  await assert.rejects(check(published,ledger,manifest.expiresAt),/Grant expired or invalid/);
});
test('reject truncated, malformed or noncanonical encodings',async()=>{
  await assert.rejects(check({...published,manifest:'%%bad%%'}),/Invalid signer artifact encoding/);
  await assert.rejects(check({...published,signature:'AAAA'}),/Invalid protected signature/);
});
